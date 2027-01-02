import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { withoutDocs } from "@r_masseater/fu4-upstream-cases/actionlint-output";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";

/** @hime5 fu4-rules.test.call-outputs.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("a reusable workflow without jobs is reported only for its missing jobs", () =>
  Effect.gen(function* checked() {
    const found = yield* lintFiles(fu4(), {
      files: {
        ".github/workflows/ci.yml": `on:\n  workflow_call:\n    outputs:\n      tag:\n        value: \${{ jobs.build.outputs.tag }}\n`,
      },
      settings: actionlint(),
    });

    expect(
      pipe(
        found,
        Arr.map(({ message }) => withoutDocs(message)),
      ),
    ).toStrictEqual(['"jobs" section is missing in workflow']);
  }).pipe(services.runPromise));

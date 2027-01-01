import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { fixtureText } from "@r_masseater/fu4-upstream-cases/cases";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmorWith } from "./plugin.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-columns.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-zizmor-audits.test.zizmor-columns.input */
const INPUT = "../fixtures/inputs/template-injection/issue-988-repro.yml";

/** @hime5 fu4-zizmor-audits.test.zizmor-columns.expected */
const EXPECTED = ["19:29", "30:57"];

test("reports findings after Japanese text at the columns that zizmor prints", () =>
  Effect.gen(function* columns() {
    const text = yield* fixtureText(import.meta.url, INPUT);
    const found = yield* lintFiles(fu4(), {
      files: { ".github/workflows/ci.yml": text },
      settings: {
        plugins: { zizmor: zizmorWith({}).plugin },
        rules: { "zizmor/template-injection": "error" },
      },
    });
    const places = pipe(
      found,
      Arr.map(({ line, column }) => `${String(line)}:${String(column)}`),
    );

    expect(places).toStrictEqual(EXPECTED);
  }).pipe(services.runPromise));

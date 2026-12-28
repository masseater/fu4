import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, String as Str, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";

/** @hime5 fu4-rules.test.self-reference.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.self-reference.both-uses */
const BOTH_USES = 2;

/** @hime5 fu4-rules.test.self-reference.action */
const ACTION =
  "name: install\ndescription: install\nruns:\n  using: composite\n  steps:\n    - run: echo hi\n      shell: bash\n";

/** @hime5 fu4-rules.test.self-reference.called */
const CALLED =
  "on:\n  workflow_call:\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n";

/** @hime5 fu4-rules.test.self-reference.workflow */
const WORKFLOW = ".github/workflows/ci.yml";

const workflowUsing = (action: string, called: string): string =>
  `on: push\njobs:\n  build:\n    uses: ${called}\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ${action}\n`;

const messagesFor = Effect.fn(function* messagesFor(text: string) {
  const found = yield* lintFiles(fu4(), {
    files: {
      ".github/actions/install/action.yml": ACTION,
      ".github/workflows/build.yml": CALLED,
      [WORKFLOW]: text,
    },
    settings: actionlint(),
    selected: [WORKFLOW],
  });
  return pipe(
    found,
    Arr.filter(
      (each) => each.rule === "actionlint/action" || each.rule === "actionlint/workflow-call",
    ),
    Arr.map((each) => `${String(each.line)}:${String(each.column)} ${each.message}`),
  );
});

test("accepts $/ self repository references that GitHub added after actionlint 1.7.12", () =>
  services.runPromise(
    Effect.gen(function* selfReference() {
      const messages = yield* messagesFor(
        workflowUsing("$/.github/actions/install", "$/.github/workflows/build.yml"),
      );

      expect(messages).toStrictEqual([]);
    }),
  ));

test("rejects a ref on a $/ self repository reference", () =>
  services.runPromise(
    Effect.gen(function* selfReferenceWithRef() {
      const messages = yield* messagesFor(
        workflowUsing("$/.github/actions/install@v1", "$/.github/workflows/build.yml@v1"),
      );

      expect(messages).toHaveLength(BOTH_USES);

      const mentionsRef = Str.includes("must not include @{ref}");

      expect(pipe(messages, Arr.every(mentionsRef))).toBe(true);
    }),
  ));

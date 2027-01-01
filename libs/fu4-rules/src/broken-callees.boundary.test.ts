import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, Record as Rec, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";

/** @hime5 fu4-rules.test.broken-callees.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.broken-callees.workflow */
const WORKFLOW = ".github/workflows/ci.yml";

/** @hime5 fu4-rules.test.broken-callees.text */
const CALLS_TWICE = `on: push
permissions: {}
jobs:
  first:
    uses: ./.github/workflows/missing.yml
  second:
    uses: ./.github/workflows/missing.yml
  build:
    needs: [first, second]
    runs-on: ubuntu-latest
    steps:
      - id: one
        uses: ./broken
      - id: two
        uses: ./broken
      - run: echo "$SEEN"
        env:
          SEEN: \${{ steps.one.outputs.a }}\${{ steps.two.outputs.b }}\${{ needs.first.outputs.c }}
`;

const reportedWith = Effect.fn(function* reportedWith(rules: readonly string[]) {
  const { plugins = {}, settings = {} } = actionlint();
  const found = yield* lintFiles(fu4(), {
    files: { "broken/action.yml": "name: broken\ninputs: text\n", [WORKFLOW]: CALLS_TWICE },
    settings: {
      plugins,
      settings,
      rules: Rec.fromIterableWith(rules, (rule): readonly [string, "error"] => [rule, "error"]),
    },
    selected: [WORKFLOW],
  });
  return pipe(
    found,
    Arr.map(({ line, rule }) => `${String(line)} ${rule}`),
  );
});

/** @hime5 fu4-rules.test.broken-callees.expression */
const EXPRESSION = "actionlint/expression";

test("the rule of each call reports a broken callee once, at its first use", () =>
  Effect.gen(function* reportedOnce() {
    const reported = yield* reportedWith([
      EXPRESSION,
      "actionlint/action",
      "actionlint/workflow-call",
    ]);

    expect(reported).toStrictEqual(["5 actionlint/workflow-call", "13 actionlint/action"]);
  }).pipe(services.runPromise));

test("the expression rule takes any output of a callee that it cannot read", () =>
  Effect.gen(function* readAsUnknown() {
    const reported = yield* reportedWith([EXPRESSION]);

    expect(reported).toStrictEqual([]);
  }).pipe(services.runPromise));

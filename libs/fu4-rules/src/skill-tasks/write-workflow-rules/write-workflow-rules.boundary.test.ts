import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { lintedIn, solutionOr, taskRepository } from "@r_masseater/fu4-upstream-cases/skill-tasks";
import type { Linted } from "@r_masseater/fu4-upstream-cases/skill-tasks";
import { Array as Arr, Effect, ManagedRuntime, String as Str, pipe } from "effect";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { CONFIG, EXPECTED_RULES, MISTAKE_RULES } from "./write-workflow-rules.test.fixture.ts";

/** @hime5 fu4-rules.test.skill-rule.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.skill-rule.expected */
const EXPECTED = [
  ".github/workflows/ci.yml:10:3 ci/job-timeout",
  "actions/cache/action.yml:1:1 ci/action-description",
];

/** @hime5 fu4-rules.test.skill-rule.outcome */
interface Outcome {
  readonly team: readonly string[];
  readonly officialRulesRan: boolean;
  readonly queried: readonly string[];
}

const isOfficial = (rule: string): boolean =>
  Str.startsWith("zizmor/")(rule) || Str.startsWith("actionlint/")(rule);

const outcomeOf = ({ found, queried }: Linted): Outcome => ({
  queried,
  team: pipe(
    found,
    Arr.filter(({ rule }) => Str.startsWith("ci/")(rule)),
    Arr.map(({ file, line, column, rule }) => `${file}:${String(line)}:${String(column)} ${rule}`),
  ),
  officialRulesRan: pipe(
    found,
    Arr.some(({ rule }) => isOfficial(rule)),
  ),
});

/** @hime5 fu4-rules.test.skill-rule.task */
const TASK = {
  rules: new URL("../../../", import.meta.url).pathname,
  start: new URL(
    "../../../../fu4/skills/write-workflow-rules/evals/timeout-and-description/start/",
    import.meta.url,
  ).pathname,
};

describe("skill task: write-workflow-rules", () => {
  test("the expected rules, or those of the repository named by FU4_TASK_DIR, report the job and the action without querying GitHub", () =>
    Effect.gen(function* expected() {
      const root = yield* solutionOr(
        taskRepository(TASK, { "vite.config.ts": CONFIG, "rules.ts": EXPECTED_RULES }),
      );
      const linted = yield* lintedIn(root);

      expect(outcomeOf(linted)).toStrictEqual({
        team: EXPECTED,
        officialRulesRan: true,
        queried: [],
      });
    }).pipe(Effect.scoped, services.runPromise));

  test("a rule without kinds fails before any file is read", () =>
    Effect.gen(function* mistake() {
      const root = yield* taskRepository(TASK, {
        "vite.config.ts": CONFIG,
        "rules.ts": MISTAKE_RULES,
      });
      const error = yield* Effect.flip(lintedIn(root));

      expect(error.message).toContain("ci/action-description");
    }).pipe(Effect.scoped, services.runPromise));
});

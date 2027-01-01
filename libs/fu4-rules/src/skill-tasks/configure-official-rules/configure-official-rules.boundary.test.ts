import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  failedOf,
  lintedIn,
  solutionOr,
  taskRepository,
} from "@r_masseater/fu4-upstream-cases/skill-tasks";
import type { Linted, Requirement } from "@r_masseater/fu4-upstream-cases/skill-tasks";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { afterAll, describe, expect, test } from "vite-plus/test";

import {
  EXPECTED_CONFIG,
  MISTAKE_CONFIG,
  SEPARATE_CONFIG,
} from "./configure-official-rules.test.fixture.ts";

/** @hime5 fu4-rules.test.skill-official.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.skill-official.ci */
const CI = ".github/workflows/ci.yml";

/** @hime5 fu4-rules.test.skill-official.forbidden-line */
const FORBIDDEN_LINE = 12;

/** @hime5 fu4-rules.test.skill-official.declared-line */
const DECLARED_LINE = 7;

/** @hime5 fu4-rules.test.skill-official.misspelled-line */
const MISSPELLED_LINE = 16;

const requirementsOf = ({ found, queried }: Linted): readonly Requirement[] => {
  const linesOf = (rule: string): readonly Linted["found"][number]["line"][] =>
    pipe(
      found,
      Arr.filter((each) => each.file === CI && each.rule === rule),
      Arr.map(({ line }) => line),
    );
  const expressions = linesOf("actionlint/expression");
  return [
    ["a misspelled variable is reported", Arr.contains(expressions, MISSPELLED_LINE)],
    ["a declared variable is accepted", !Arr.contains(expressions, DECLARED_LINE)],
    [
      "only the action of ci-tools is reported as forbidden",
      Arr.isReadonlyArrayNonEmpty(linesOf("zizmor/forbidden-uses")) &&
        pipe(
          linesOf("zizmor/forbidden-uses"),
          Arr.every((line) => line === FORBIDDEN_LINE),
        ),
    ],
    [
      "other audits keep running",
      Arr.isReadonlyArrayNonEmpty(linesOf("zizmor/template-injection")),
    ],
    ["no audit queries GitHub", Arr.isReadonlyArrayEmpty(queried)],
  ];
};

/** @hime5 fu4-rules.test.skill-official.task */
const TASK = {
  rules: new URL("../../../", import.meta.url).pathname,
  start: new URL(
    "../../../skills/configure-official-rules/evals/named-variables/start/",
    import.meta.url,
  ).pathname,
};

describe("skill task: configure-official-rules", () => {
  test("the options given to recommended(), or the repository named by FU4_TASK_DIR, meet every requirement", () =>
    Effect.gen(function* expected() {
      const root = yield* solutionOr(taskRepository(TASK, { "vite.config.ts": EXPECTED_CONFIG }));
      const linted = yield* lintedIn(root);

      expect(failedOf(requirementsOf(linted))).toStrictEqual([]);
    }).pipe(Effect.scoped, services.runPromise));

  test("the options given to actionlint() and zizmor() meet every requirement", () =>
    Effect.gen(function* separate() {
      const root = yield* taskRepository(TASK, { "vite.config.ts": SEPARATE_CONFIG });
      const linted = yield* lintedIn(root);

      expect(failedOf(requirementsOf(linted))).toStrictEqual([]);
    }).pipe(Effect.scoped, services.runPromise));

  test("the variables of a later layer replace the earlier ones", () =>
    Effect.gen(function* mistake() {
      const root = yield* taskRepository(TASK, { "vite.config.ts": MISTAKE_CONFIG });
      const linted = yield* lintedIn(root);

      expect(failedOf(requirementsOf(linted))).toStrictEqual(["a declared variable is accepted"]);
    }).pipe(Effect.scoped, services.runPromise));
});

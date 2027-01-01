import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  failedOf,
  lintedIn,
  solutionOr,
  taskRepository,
} from "@r_masseater/fu4-upstream-cases/skill-tasks";
import type { Linted, Requirement } from "@r_masseater/fu4-upstream-cases/skill-tasks";
import { Array as Arr, Effect, ManagedRuntime, String as Str, pipe } from "effect";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { EXPECTED_CONFIG, MISTAKE_CONFIG } from "./lint-github-workflows.test.fixture.ts";

/** @hime5 fu4-rules.test.skill-lint.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.skill-lint.ci */
const CI = ".github/workflows/ci.yml";

/** @hime5 fu4-rules.test.skill-lint.release */
const RELEASE = ".github/workflows/release.yml";

const of =
  (found: Linted["found"]) =>
  (file: string, rule: string): Linted["found"] =>
    pipe(
      found,
      Arr.filter((each) => each.file === file && each.rule === rule),
    );

const requirementsOf = ({ found, queried }: Linted): readonly Requirement[] => {
  const at = of(found);
  return [
    ["actionlint checks run", Arr.isReadonlyArrayNonEmpty(at(CI, "actionlint/expression"))],
    ["zizmor audits run", Arr.isReadonlyArrayNonEmpty(at(CI, "zizmor/template-injection"))],
    [
      "unpinned actions are not reported",
      pipe(
        found,
        Arr.every(({ rule }) => rule !== "zizmor/unpinned-uses"),
      ),
    ],
    [
      "full history is reported in ci.yml",
      Arr.isReadonlyArrayNonEmpty(at(CI, "practices/full-history-checkout")),
    ],
    [
      "full history is allowed in release.yml",
      Arr.isReadonlyArrayEmpty(at(RELEASE, "practices/full-history-checkout")),
    ],
    [
      "the vendored workflow is not linted",
      pipe(
        found,
        Arr.every(({ file }) => !Str.includes("vendored")(file)),
      ),
    ],
    ["no audit queries GitHub", Arr.isReadonlyArrayEmpty(queried)],
  ];
};

/** @hime5 fu4-rules.test.skill-lint.task */
const TASK = {
  rules: new URL("../../../", import.meta.url).pathname,
  start: new URL(
    "../../../../fu4/skills/lint-github-workflows/evals/mixed-workflows/start/",
    import.meta.url,
  ).pathname,
};

describe("skill task: lint-github-workflows", () => {
  test("the expected configuration, or the repository named by FU4_TASK_DIR, meets every requirement", () =>
    Effect.gen(function* expected() {
      const root = yield* solutionOr(taskRepository(TASK, { "vite.config.ts": EXPECTED_CONFIG }));
      const linted = yield* lintedIn(root);

      expect(failedOf(requirementsOf(linted))).toStrictEqual([]);
    }).pipe(Effect.scoped, services.runPromise));

  test("rule ids without the plugin name fail before any file is read", () =>
    Effect.gen(function* mistake() {
      const root = yield* taskRepository(TASK, { "vite.config.ts": MISTAKE_CONFIG });
      const error = yield* Effect.flip(lintedIn(root));

      expect(error.message).toContain("unpinned-uses");
    }).pipe(Effect.scoped, services.runPromise));
});

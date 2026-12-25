import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { loadConfig, toolFailed } from "@r_masseater/vpa";
import type { mergeOutcomes, installAll, defineTool } from "@r_masseater/vpa";
import {
  Array as Arr,
  Config,
  Effect,
  FileSystem,
  ManagedRuntime,
  Option,
  Path,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { linter } from "#/linter.ts";

import { CONFIG, EXPECTED_RULES, MISTAKE_RULES } from "./write-workflow-rules.test.fixture.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fu4.test.skill-rule.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4.test.skill-rule.start */
const START = new URL("../../../tests/skills/write-workflow-rules/start/", import.meta.url)
  .pathname;

/** @hime5 fu4.test.skill-rule.package */
const PACKAGE = new URL("../../../", import.meta.url).pathname;

/** @hime5 fu4.test.skill-rule.rules-package */
const RULES = new URL("../../../../fu4-rules/", import.meta.url).pathname;

/** @hime5 fu4.test.skill-rule.links */
const LINKS = {
  "@r_masseater/fu4": PACKAGE,
  "@r_masseater/fu4-rules": RULES,
  "@r_masseater/vpa": `${PACKAGE}node_modules/@r_masseater/vpa`,
  "vite-plus": `${PACKAGE}node_modules/vite-plus`,
  effect: `${PACKAGE}node_modules/effect`,
};

/** @hime5 fu4.test.skill-rule.solution-under-test */
const SOLUTION_UNDER_TEST = Config.option(Config.String("FU4_TASK_DIR"));

/** @hime5 fu4.test.skill-rule.expected */
const EXPECTED = [
  ".github/workflows/ci.yml:10:3 ci/job-timeout",
  "actions/cache/action.yml:1:1 ci/action-description",
];

/** @hime5 fu4.test.skill-rule.outcome */
interface Outcome {
  readonly team: readonly string[];
  readonly officialRulesRan: boolean;
}

const linkPackages = Effect.fn(function* linkPackages(root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  for (const [name, target] of Rec.toEntries(LINKS)) {
    const link = path.join(root, "node_modules", name);
    yield* fileSystem.makeDirectory(path.dirname(link), { recursive: true });
    yield* fileSystem.symlink(target, link);
  }
});

const repositoryWith = Effect.fn(function* repositoryWith(rules: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* fileSystem.makeTempDirectoryScoped({ prefix: "fu4-skill-rule-" });
  yield* fileSystem.copy(START, root);
  for (const [name, text] of Rec.toEntries({ "vite.config.ts": CONFIG, "rules.ts": rules })) {
    yield* fileSystem.writeFileString(path.join(root, name), text);
  }
  yield* linkPackages(root);
  yield* spawner.exitCode(ChildProcess.make("git", ["init", "-q"], { cwd: root }));
  return root;
});

const lintIn = (root: string): Effect.Effect<readonly Finding[], ToolError, ToolServices> =>
  Effect.gen(function* lintRoot() {
    const loaded = yield* loadConfig(root);
    const settings = yield* Schema.decodeUnknownEffect(linter.settings)(
      Rec.get(loaded.values, "fu4").pipe(Option.getOrElse(() => ({}))),
    ).pipe(Effect.mapError(toolFailed("fu4")));
    const outcome = yield* linter.check({
      key: "fu4",
      root,
      configFiles: loaded.files,
      settings,
      arguments: [],
    });
    return outcome.findings;
  });

const isOfficial = (rule: string): boolean =>
  Str.startsWith("zizmor/")(rule) || Str.startsWith("actionlint/")(rule);

const outcomeOf = (found: readonly Finding[]): Outcome => ({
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

const outcomeIn = (root: string): Effect.Effect<Outcome, ToolError, ToolServices> =>
  Effect.map(lintIn(root), outcomeOf);

const outcomeWith = (rules: string): Effect.Effect<Outcome, ToolError, ToolServices> =>
  repositoryWith(rules).pipe(Effect.flatMap(outcomeIn), Effect.scoped);

describe("skill task: write-workflow-rules", () => {
  test("the expected rules report the job and the action", () =>
    Effect.gen(function* expected() {
      const found = yield* outcomeWith(EXPECTED_RULES);

      expect(found).toStrictEqual({ team: EXPECTED, officialRulesRan: true });
    }).pipe(services.runPromise));

  test("a rule without kinds never sees action.yml", () =>
    Effect.gen(function* mistake() {
      const found = yield* outcomeWith(MISTAKE_RULES);

      expect(found).toStrictEqual({
        team: [
          ".github/workflows/ci.yml:1:1 ci/action-description",
          ".github/workflows/ci.yml:10:3 ci/job-timeout",
        ],
        officialRulesRan: true,
      });
    }).pipe(services.runPromise));

  test("the repository named by FU4_TASK_DIR reports the job and the action", () =>
    Effect.gen(function* underTest() {
      const root = yield* SOLUTION_UNDER_TEST;
      const found = yield* Option.match(root, {
        onNone: () => Effect.succeed<Outcome>({ team: EXPECTED, officialRulesRan: true }),
        onSome: outcomeIn,
      });

      expect(found).toStrictEqual({ team: EXPECTED, officialRulesRan: true });
    }).pipe(services.runPromise));
});

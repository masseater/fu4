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
import { FetchHttpClient } from "effect/http";
import type { PlatformError } from "effect/PlatformError";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { linter } from "#/linter.ts";

import { EXPECTED_CONFIG, MISTAKE_CONFIG } from "./lint-github-workflows.test.fixture.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fu4.test.skill-lint.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4.test.skill-lint.start */
const START = new URL(
  "../../../skills/lint-github-workflows/evals/mixed-workflows/start/",
  import.meta.url,
).pathname;

/** @hime5 fu4.test.skill-lint.package */
const PACKAGE = new URL("../../../", import.meta.url).pathname;

/** @hime5 fu4.test.skill-lint.rules-package */
const RULES = new URL("../../../../fu4-rules/", import.meta.url).pathname;

/** @hime5 fu4.test.skill-lint.links */
const LINKS = {
  "@r_masseater/fu4": PACKAGE,
  "@r_masseater/fu4-rules": RULES,
  "@r_masseater/vpa": `${PACKAGE}node_modules/@r_masseater/vpa`,
  "vite-plus": `${PACKAGE}node_modules/vite-plus`,
  effect: `${PACKAGE}node_modules/effect`,
};

/** @hime5 fu4.test.skill-lint.ci */
const CI = ".github/workflows/ci.yml";

/** @hime5 fu4.test.skill-lint.release */
const RELEASE = ".github/workflows/release.yml";

/** @hime5 fu4.test.skill-lint.solution-under-test */
const SOLUTION_UNDER_TEST = Config.option(Config.String("FU4_TASK_DIR"));

/** @hime5 fu4.test.skill-lint.requirement */
type Requirement = readonly [string, boolean];

/** @hime5 fu4.test.skill-lint.run */
interface Run {
  readonly found: readonly Finding[];
  readonly queried: readonly string[];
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

const repositoryWith = Effect.fn(function* repositoryWith(config: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* fileSystem.makeTempDirectoryScoped({ prefix: "fu4-skill-lint-" });
  yield* fileSystem.copy(START, root);
  yield* fileSystem.writeFileString(path.join(root, "vite.config.ts"), config);
  yield* linkPackages(root);
  yield* spawner.exitCode(ChildProcess.make("git", ["init", "-q"], { cwd: root }));
  return root;
});

const runIn = (root: string): Effect.Effect<Run, ToolError, ToolServices> =>
  Effect.gen(function* inRoot() {
    const queried: string[] = [];
    const fakeFetch: typeof globalThis.fetch = (input) => {
      queried.push(new Request(input).url);
      return Promise.resolve(new Response("", { status: 404 }));
    };
    const loaded = yield* loadConfig(root);
    const settings = yield* Schema.decodeUnknownEffect(linter.settings)(
      Rec.get(loaded.values, "fu4").pipe(Option.getOrElse(() => ({}))),
    ).pipe(Effect.mapError(toolFailed("fu4")));
    const outcome = yield* linter
      .check({
        key: "fu4",
        root,
        configFiles: loaded.files,
        settings,
        arguments: [],
      })
      .pipe(Effect.provideService(FetchHttpClient.Fetch, fakeFetch));
    return { found: outcome.findings, queried };
  });

const of =
  (found: readonly Finding[]) =>
  (file: string, rule: string): readonly Finding[] =>
    pipe(
      found,
      Arr.filter((each) => each.file === file && each.rule === rule),
    );

const requirementsOf = ({ found, queried }: Run): readonly Requirement[] => {
  const at = of(found);
  return [
    ["actionlint checks run", Arr.isReadonlyArrayNonEmpty(at(CI, "actionlint/expression"))],
    ["zizmor audits run", Arr.isReadonlyArrayNonEmpty(at(CI, "zizmor/template-injection"))],
    ["the gpu label is accepted", Arr.isReadonlyArrayEmpty(at(CI, "actionlint/runner-label"))],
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

const failedRequirements = (
  root: string,
): Effect.Effect<readonly string[], ToolError, ToolServices> =>
  runIn(root).pipe(
    Effect.map((run) =>
      pipe(
        requirementsOf(run),
        Arr.filter(([, passed]) => !passed),
        Arr.map(([name]) => name),
      ),
    ),
  );

const inRepository = <Value, Failure>(
  config: string,
  body: (root: string) => Effect.Effect<Value, Failure, ToolServices>,
): Effect.Effect<Value, Failure | PlatformError, ToolServices> =>
  repositoryWith(config).pipe(Effect.flatMap(body), Effect.scoped);

describe("skill task: lint-github-workflows", () => {
  test("the expected configuration meets every requirement", () =>
    Effect.gen(function* expected() {
      const failed = yield* inRepository(EXPECTED_CONFIG, failedRequirements);

      expect(failed).toStrictEqual([]);
    }).pipe(services.runPromise));

  test("rule ids without the plugin name fail before any file is read", () =>
    Effect.gen(function* mistake() {
      const error = yield* inRepository(MISTAKE_CONFIG, runIn).pipe(Effect.flip);

      expect(error.message).toContain("unpinned-uses");
    }).pipe(services.runPromise));

  test("the repository named by FU4_TASK_DIR meets every requirement", () =>
    Effect.gen(function* underTest() {
      const root = yield* SOLUTION_UNDER_TEST;
      const failed = yield* Option.match(root, {
        onNone: () => Effect.succeed<readonly string[]>([]),
        onSome: failedRequirements,
      });

      expect(failed).toStrictEqual([]);
    }).pipe(services.runPromise));
});

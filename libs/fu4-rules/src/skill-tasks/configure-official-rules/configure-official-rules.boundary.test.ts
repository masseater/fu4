import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import type { mergeOutcomes, installAll, defineTool } from "@r_masseater/vpa";
import { checkTool } from "@r_masseater/vpa/run";
import {
  Array as Arr,
  Config,
  ConfigProvider,
  Effect,
  FileSystem,
  ManagedRuntime,
  Option,
  Path,
  Record as Rec,
  pipe,
} from "effect";
import { FetchHttpClient } from "effect/http";
import type { PlatformError } from "effect/PlatformError";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, describe, expect, test } from "vite-plus/test";

import {
  EXPECTED_CONFIG,
  MISTAKE_CONFIG,
  SEPARATE_CONFIG,
} from "./configure-official-rules.test.fixture.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fu4-rules.test.skill-official.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.skill-official.start */
const START = new URL(
  "../../../skills/configure-official-rules/evals/named-variables/start/",
  import.meta.url,
).pathname;

/** @hime5 fu4-rules.test.skill-official.package */
const PACKAGE = new URL("../../../", import.meta.url).pathname;

/** @hime5 fu4-rules.test.skill-official.links */
const LINKS = {
  "@r_masseater/fu4": `${PACKAGE}node_modules/@r_masseater/fu4`,
  "@r_masseater/fu4-rules": PACKAGE,
  "@r_masseater/vpa": `${PACKAGE}node_modules/@r_masseater/vpa`,
  "vite-plus": `${PACKAGE}node_modules/vite-plus`,
  effect: `${PACKAGE}node_modules/effect`,
};

/** @hime5 fu4-rules.test.skill-official.ci */
const CI = ".github/workflows/ci.yml";

/** @hime5 fu4-rules.test.skill-official.solution-under-test */
const SOLUTION_UNDER_TEST = Config.option(Config.String("FU4_TASK_DIR"));

/** @hime5 fu4-rules.test.skill-official.not-found */
const NOT_FOUND = 404;

/** @hime5 fu4-rules.test.skill-official.with-token */
const WITH_TOKEN = ConfigProvider.fromEnv({ env: { GH_TOKEN: "test-token" } });

/** @hime5 fu4-rules.test.skill-official.requirement */
type Requirement = readonly [string, boolean];

/** @hime5 fu4-rules.test.skill-official.run */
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
  const root = yield* fileSystem.makeTempDirectoryScoped({ prefix: "fu4-skill-official-" });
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
      return Promise.resolve(new Response("", { status: NOT_FOUND }));
    };
    const outcome = yield* checkTool(fu4(), root).pipe(
      Effect.provideService(FetchHttpClient.Fetch, fakeFetch),
      Effect.provideService(ConfigProvider.ConfigProvider, WITH_TOKEN),
    );
    return { found: outcome.findings, queried };
  });

/** @hime5 fu4-rules.test.skill-official.forbidden-line */
const FORBIDDEN_LINE = 12;

/** @hime5 fu4-rules.test.skill-official.declared-line */
const DECLARED_LINE = 7;

/** @hime5 fu4-rules.test.skill-official.misspelled-line */
const MISSPELLED_LINE = 16;

const requirementsOf = ({ found, queried }: Run): readonly Requirement[] => {
  const linesOf = (rule: string): readonly Finding["line"][] =>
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

describe("skill task: configure-official-rules", () => {
  test.each([
    { functions: "recommended()", config: EXPECTED_CONFIG },
    { functions: "actionlint() and zizmor()", config: SEPARATE_CONFIG },
  ])("the options given to $functions meet every requirement", ({ config }) =>
    Effect.gen(function* expected() {
      const failed = yield* inRepository(config, failedRequirements);

      expect(failed).toStrictEqual([]);
    }).pipe(services.runPromise),
  );

  test("the variables of a later layer replace the earlier ones", () =>
    Effect.gen(function* mistake() {
      const failed = yield* inRepository(MISTAKE_CONFIG, failedRequirements);

      expect(failed).toStrictEqual(["a declared variable is accepted"]);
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

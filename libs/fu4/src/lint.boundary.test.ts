import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { mergeOutcomes, installAll, defineTool } from "@r_masseater/vpa";
import type { Scope } from "effect";
import {
  Array as Arr,
  Effect,
  FileSystem,
  ManagedRuntime,
  Option,
  Path,
  Record,
  pipe,
} from "effect";
import type { PlatformError } from "effect/PlatformError";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, expect, test } from "vite-plus/test";

import { scriptLanguage } from "#/config/index.ts";
import type { Fu4Config, RuleContext } from "#/config/index.ts";

import { definePlugin, defineRule, lintText, nativePlugin } from "./index.ts";
import { linter } from "./linter.ts";

/** @hime5 fu4.test.lint.bash */
const BASH = scriptLanguage().bash;

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fu4.test.lint.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4.test.lint.no-rules */
const NO_RULES = 0;

/** @hime5 fu4.test.lint.workflow-path */
const WORKFLOW = ".github/workflows/ci.yml";

/** @hime5 fu4.test.lint.action-path */
const ACTION = "actions/setup/action.yml";

/** @hime5 fu4.test.lint.workflow-source */
const SOURCE = "on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n";

/** @hime5 fu4.test.lint.top */
const TOP = 1;

const firstKey = (context: RuleContext): string =>
  pipe(
    Option.fromNullishOr(context.source.yaml),
    Option.flatMap((root) => Arr.head(root.children)),
    Option.map((key) => key.value),
    Option.getOrElse(() => ""),
  );

/** @hime5 fu4.test.lint.example-plugin */
const example = definePlugin({
  rules: {
    "first-key": defineRule({
      meta: { description: "Reports the first top-level key" },
      check: (context) => {
        context.report({ message: firstKey(context), line: TOP, column: TOP });
      },
    }),
    "action-name": defineRule({
      meta: { description: "Reports the action file's name", kinds: ["action"] },
      check: (context) => {
        context.report({ message: context.kind, line: TOP, column: TOP });
      },
    }),
    "reads-project": defineRule({
      meta: { description: "Reads another file through the project", readsOtherFiles: true },
      check: (context) => {
        const found = pipe(
          context.project.read("notes.txt"),
          Option.getOrElse(() => "missing"),
        );
        context.report({ message: found, line: TOP, column: TOP });
      },
    }),
    "parses-script": defineRule({
      meta: { description: "Parses a bash script" },
      check: (context) => {
        const root = pipe(
          Option.fromNullishOr(context.parseScript(BASH, "echo hi\n").syntax),
          Option.map((syntax) => syntax.type),
          Option.getOrElse(() => "none"),
        );
        context.report({ message: root, line: TOP, column: TOP });
      },
    }),
    "effect-rule": defineRule({
      meta: { description: "Reports from an Effect" },
      check: (context) =>
        Effect.sync(() => {
          context.report({ message: "from effect", line: TOP, column: TOP });
        }),
    }),
    "says-hello": defineRule({
      meta: { description: "Reports what the notes say without reading them" },
      check: (context) => {
        context.report({ message: "hello", line: TOP, column: TOP });
      },
    }),
    crashes: defineRule({
      meta: { description: "Throws" },
      check: () => {
        throw new Error("boom");
      },
    }),
  },
});

const configWith = (rules: NonNullable<Fu4Config["rules"]>, extra: Fu4Config = {}): Fu4Config => ({
  plugins: { example },
  rules,
  ...extra,
});

/** @hime5 fu4.test.lint.native-plugin */
const NATIVE = new URL("../test-plugin/Cargo.toml", import.meta.url).href;

/** @hime5 fu4.test.lint.native-timeout */
const NATIVE_TIMEOUT = 600_000;

/** @hime5 fu4.test.lint.checked */
type Checked = Effect.Effect<readonly Finding[], ToolError, ToolServices>;

const repositoryOf = (
  files: Readonly<Record<string, string>>,
): Effect.Effect<
  string,
  PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> =>
  Effect.gen(function* fixture() {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const root = yield* fileSystem.makeTempDirectoryScoped();
    for (const [name, text] of Record.toEntries(files)) {
      const file = path.join(root, name);
      yield* fileSystem.makeDirectory(path.dirname(file), { recursive: true });
      yield* fileSystem.writeFileString(file, text);
    }
    yield* spawner.exitCode(ChildProcess.make("git", ["init", "-q"], { cwd: root }));
    return root;
  });

const lintFiles = (files: Readonly<Record<string, string>>, settings: Fu4Config): Checked =>
  repositoryOf(files).pipe(
    Effect.flatMap((root) =>
      linter.check({ key: "fu4", root, configFiles: [], settings, arguments: [] }),
    ),
    Effect.map(({ findings }) => findings),
    Effect.scoped,
  );

const messagesOf = (findings: readonly Finding[]): readonly string[] =>
  pipe(
    findings,
    Arr.map(({ message }) => message),
  );

test("reports a workflow that is not UTF-8 instead of stopping the run", () =>
  Effect.gen(function* notUtf8() {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const root = yield* fileSystem.makeTempDirectoryScoped();
    const file = path.join(root, ".github/workflows/bad.yml");
    yield* fileSystem.makeDirectory(path.dirname(file), { recursive: true });
    yield* fileSystem.writeFile(file, Buffer.from("fffe", "hex"));
    yield* spawner.exitCode(ChildProcess.make("git", ["init", "-q"], { cwd: root }));
    const { findings } = yield* linter.check({
      key: "fu4",
      root,
      configFiles: [],
      settings: configWith({ "example/first-key": "error" }),
      arguments: [],
    });

    expect(
      pipe(
        findings,
        Arr.map(({ rule }) => rule),
      ),
    ).toStrictEqual(["utf8"]);
  }).pipe(Effect.scoped, services.runPromise));

test("runs enabled plugin rules and names each finding by plugin and rule", () =>
  Effect.gen(function* reports() {
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE },
      configWith({ "example/first-key": "error" }),
    );

    expect(findings).toMatchObject([
      {
        rule: "example/first-key",
        file: WORKFLOW,
        line: TOP,
        column: TOP,
        message: "on",
      },
    ]);
  }).pipe(services.runPromise));

test("runs a rule only on the input kinds it declares", () =>
  Effect.gen(function* kinds() {
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE, [ACTION]: "name: setup\n" },
      configWith({ "example/action-name": "error" }),
    );

    expect(findings).toMatchObject([{ file: ACTION, message: "action" }]);
  }).pipe(services.runPromise));

test("applies overrides and ignores by path", () =>
  Effect.gen(function* overrides() {
    const findings = yield* lintFiles(
      {
        [WORKFLOW]: SOURCE,
        ".github/workflows/other.yml": SOURCE,
        ".github/workflows/vendored-sync.yml": SOURCE,
      },
      configWith(
        { "example/first-key": "error" },
        {
          overrides: [{ files: ["**/other.yml"], rules: { "example/first-key": "off" } }],
          ignores: [".github/workflows/vendored-*.yml"],
        },
      ),
    );

    expect(findings).toMatchObject([{ file: WORKFLOW }]);
  }).pipe(services.runPromise));

test("gives rules the project's files, script parsing and Effect results", () =>
  Effect.gen(function* context() {
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE, "notes.txt": "hello" },
      configWith({
        "example/reads-project": "error",
        "example/parses-script": "error",
        "example/effect-rule": "error",
      }),
    );

    expect(messagesOf(findings)).toStrictEqual(["from effect", "hello", "program"]);
  }).pipe(services.runPromise));

test("reports the findings of a later run in the order of the first run", () =>
  Effect.gen(function* later() {
    const settings = configWith({
      "example/reads-project": "error",
      "example/parses-script": "error",
      "example/effect-rule": "error",
      "example/says-hello": "error",
    });
    const runs = yield* repositoryOf({ [WORKFLOW]: SOURCE, "notes.txt": "hello" }).pipe(
      Effect.map((root) =>
        linter.check({ key: "fu4", root, configFiles: [], settings, arguments: [] }),
      ),
      Effect.flatMap((check) => Effect.all([check, check], { concurrency: 1 })),
      Effect.scoped,
    );
    const inOrder = [
      ["from effect", "example/effect-rule"],
      ["hello", "example/reads-project"],
      ["hello", "example/says-hello"],
      ["program", "example/parses-script"],
    ];

    expect(
      pipe(
        runs,
        Arr.map(({ findings }) =>
          pipe(
            findings,
            Arr.map(({ message, rule }) => [message, rule]),
          ),
        ),
      ),
    ).toStrictEqual([inOrder, inOrder]);
  }).pipe(services.runPromise));

test("fails with the rule and file when a rule throws", () =>
  Effect.gen(function* crash() {
    const failure = yield* lintFiles(
      { [WORKFLOW]: SOURCE },
      configWith({ "example/crashes": "error" }),
    ).pipe(Effect.flip);

    expect(failure.message).toContain(`fu4 rule example/crashes failed on ${WORKFLOW}`);
  }).pipe(services.runPromise));

test("takes the plugins, rules, settings and overrides of the configs a config extends", () =>
  Effect.gen(function* extended() {
    const base = configWith({ "example/first-key": "error" });
    const quiet: Fu4Config = {
      overrides: [
        { files: [".github/workflows/quiet.yml"], rules: { "example/first-key": "off" } },
      ],
    };
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE, ".github/workflows/quiet.yml": SOURCE },
      { extends: [base, quiet], rules: { "example/first-key": "error" } },
    );

    expect(
      pipe(
        findings,
        Arr.map(({ file }) => file),
      ),
    ).toStrictEqual([WORKFLOW]);
  }).pipe(services.runPromise));

test("enables no rule when the settings name none", () =>
  Effect.gen(function* none() {
    const outcome = yield* repositoryOf({ [WORKFLOW]: SOURCE }).pipe(
      Effect.flatMap((root) =>
        linter.check({ key: "fu4", root, configFiles: [], settings: {}, arguments: [] }),
      ),
      Effect.scoped,
    );

    expect(outcome.rules).toBe(NO_RULES);
  }).pipe(services.runPromise));

test("lints a text with an explicit input kind", () =>
  Effect.gen(function* text() {
    const diagnostics = yield* lintText({
      root: ".",
      path: "test.yaml",
      kind: "workflow",
      text: SOURCE,
      config: configWith({ "example/first-key": "error" }),
    });

    expect(
      pipe(
        diagnostics,
        Arr.map(({ message }) => message),
      ),
    ).toStrictEqual(["on"]);
  }).pipe(services.runPromise));

test(
  "runs a rule written in Rust next to the TypeScript rules",
  () =>
    Effect.gen(function* native() {
      const findings = yield* lintFiles(
        {
          [WORKFLOW]: SOURCE,
          ".github/workflows/named.yml": "name: named\non: push\n",
        },
        {
          plugins: { example, rs: nativePlugin(NATIVE) },
          rules: { "example/first-key": "error", "rs/workflow-name": "error" },
        },
      );

      expect(
        pipe(
          findings,
          Arr.map(({ rule, file }) => `${rule} ${file}`),
        ),
      ).toStrictEqual([
        `example/first-key ${WORKFLOW}`,
        `rs/workflow-name ${WORKFLOW}`,
        `example/first-key .github/workflows/named.yml`,
      ]);
    }).pipe(services.runPromise),
  NATIVE_TIMEOUT,
);

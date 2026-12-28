import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { mergeOutcomes, installAll, defineTool } from "@r_masseater/vpa";
import type { Scope } from "effect";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Function as Fn,
  ManagedRuntime,
  Option,
  Order,
  Path,
  Predicate,
  Record,
  Schema,
  String as Str,
  Struct,
  pipe,
} from "effect";
import type { PlatformError } from "effect/PlatformError";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, expect, expectTypeOf, test } from "vite-plus/test";

import { scriptLanguage } from "#/config/index.ts";
import type {
  Fu4Config,
  Position,
  Project,
  Rule,
  RuleContext,
  Source,
  SyntaxNode,
  YamlNode,
} from "#/config/index.ts";

import { definePlugin, defineRule, inputKind, lintText, nativePlugin } from "./index.ts";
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

/** @hime5 fu4.test.lint.docs */
const DOCS = "https://example.com/docs#rule";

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
      meta: { description: "Reports the first top-level key", kinds: ["workflow"] },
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
      meta: {
        description: "Reads another file through the project",
        kinds: ["workflow"],
        readsOtherFiles: true,
      },
      check: (context) => {
        const found = pipe(
          context.project.read("notes.txt"),
          Option.getOrElse(() => "missing"),
        );
        context.report({ message: found, line: TOP, column: TOP });
      },
    }),
    "parses-script": defineRule({
      meta: { description: "Parses a bash script", kinds: ["workflow"] },
      check: (context) => {
        const root = pipe(
          Option.fromNullishOr(context.parseScript(BASH, "echo hi\n").syntax),
          Option.map((syntax) => syntax.type),
          Option.getOrElse(() => "none"),
        );
        context.report({ message: root, line: TOP, column: TOP });
      },
    }),
    "parses-yaml": defineRule({
      meta: { description: "Parses YAML text that is not a file", kinds: ["workflow"] },
      check: ({ parseYaml, report }) => {
        const keys = pipe(
          Arr.fromNullishOr(parseYaml("fetched: true\n").yaml),
          Arr.flatMap(({ children }) => children),
          Arr.map(({ value }) => value),
        );
        report({ message: Arr.join(keys, " "), line: TOP, column: TOP });
      },
    }),
    "effect-rule": defineRule({
      meta: { description: "Reports from an Effect", kinds: ["workflow"] },
      check: (context) =>
        Effect.sync(() => {
          context.report({ message: "from effect", line: TOP, column: TOP });
        }),
    }),
    "says-hello": defineRule({
      meta: { description: "Reports what the notes say without reading them", kinds: ["workflow"] },
      check: (context) => {
        context.report({ message: "hello", line: TOP, column: TOP });
      },
    }),
    crashes: defineRule({
      meta: { description: "Throws", kinds: ["workflow"] },
      check: () => {
        throw new Error("boom");
      },
    }),
    "effect-crashes": defineRule({
      meta: { description: "Reports, then dies", kinds: ["workflow"] },
      check: ({ report }) => {
        report({ message: "found before the error", line: TOP, column: TOP });
        return Effect.die(new Error("later boom"));
      },
    }),
  },
});

const configWith = (rules: NonNullable<Fu4Config["rules"]>, extra: Fu4Config = {}): Fu4Config => ({
  plugins: { example },
  rules,
  ...extra,
});

/** @hime5 fu4.test.lint.other-workflow */
const OTHER = ".github/workflows/other.yml";

/** @hime5 fu4.test.lint.notes */
const NOTES = "notes.txt";

/** @hime5 fu4.test.lint.seen */
const seen = new WeakSet<Project>();

/** @hime5 fu4.test.lint.settled */
const settled = new WeakSet<Project>();

const undeclared = (ask: (project: Project) => unknown): Rule =>
  defineRule({
    meta: { description: "Looks outside its file without saying so", kinds: ["workflow"] },
    check: (context) => {
      context.report({ message: String(ask(context.project)), line: TOP, column: TOP });
    },
  });

/** @hime5 fu4.test.lint.kinds */
const KINDS = Record.values(inputKind());

/** @hime5 fu4.test.lint.key-after-emoji */
const KEY = "FOO";

/** @hime5 fu4.test.lint.emoji-source */
const AFTER_EMOJI = `env: { "😀": "a", ${KEY}: "ubuntu-20.04" }\n`;

const nodesOf = (node: YamlNode): readonly YamlNode[] => [
  node,
  ...pipe(node.children, Arr.flatMap(nodesOf)),
];

const nodePlace = ({ yaml }: Source): Option.Option<Position> =>
  pipe(
    Arr.fromNullishOr(yaml),
    Arr.flatMap(nodesOf),
    Arr.findFirst(({ value }) => value === KEY),
  );

const offsetPlace = ({ text, positionOf }: Source): Option.Option<Position> =>
  Option.map(Str.indexOf(KEY)(text), positionOf);

const placedBy = (placeOf: (source: Source) => Option.Option<Position>): Rule =>
  defineRule({
    meta: { description: "Reports where the key is", kinds: ["workflow"] },
    check: ({ source, report }) => {
      for (const { line, column } of Option.toArray(placeOf(source))) {
        report({ message: KEY, line, column });
      }
    },
  });

/** @hime5 fu4.test.lint.outside-plugin */
const outside = definePlugin({
  rules: {
    kind: defineRule({
      meta: { description: "Reports the input kind", kinds: KINDS },
      check: (context) => {
        context.report({ message: context.kind, line: TOP, column: TOP });
      },
    }),
    setting: defineRule({
      meta: { description: "Reports the names of the settings", kinds: ["workflow"] },
      check: (context) => {
        const names = Arr.join(Record.keys(context.settings), " ");
        context.report({ message: names, line: TOP, column: TOP });
      },
    }),
    waits: defineRule({
      meta: { description: "Takes its time", kinds: ["workflow"], readsOtherFiles: true },
      check: ({ project }) =>
        Effect.andThen(
          Effect.sleep("20 millis"),
          Effect.sync(() => {
            settled.add(project);
          }),
        ),
    }),
    "later-phase": defineRule({
      meta: {
        description: "Reports whether the rule of the earlier phase is over",
        kinds: ["workflow"],
        phase: 1,
        readsOtherFiles: true,
      },
      check: ({ project, report }) => {
        report({ message: String(settled.has(project)), line: TOP, column: TOP });
      },
    }),
    "first-of-project": defineRule({
      meta: {
        description: "Reports the first file of a project object",
        kinds: ["workflow"],
        readsOtherFiles: true,
      },
      check: (context) => {
        if (!seen.has(context.project)) {
          seen.add(context.project);
          context.report({ message: "first", line: TOP, column: TOP });
        }
      },
    }),
    needy: defineRule({
      meta: { description: "Reports nothing without names", kinds: ["workflow"] },
      needs: ({ outside: given }) => {
        if (Predicate.hasProperty(given, "names")) {
          return Option.none();
        }
        return Option.some("settings: { outside: { names: [...] } }");
      },
      check: (context) => {
        context.report({ message: "needy", line: TOP, column: TOP });
      },
    }),
    "key-by-node": placedBy(nodePlace),
    "key-by-offset": placedBy(offsetPlace),
    root: undeclared(({ root }) => root),
    exists: undeclared(({ exists }) => exists(NOTES)),
    read: undeclared(({ read }) => read(NOTES)),
    parse: undeclared(({ parse }) => parse(WORKFLOW)),
  },
});

const syntaxNodesOf = (node: SyntaxNode): readonly SyntaxNode[] => [
  node,
  ...pipe(node.namedChildren, Arr.flatMap(syntaxNodesOf)),
];

/** @hime5 fu4.test.lint.places-plugin */
const places = definePlugin({
  rules: {
    scalars: defineRule({
      meta: { description: "Offers to quote every plain scalar", kinds: ["workflow"] },
      check: (context) => {
        const nodes = pipe(
          Option.toArray(Option.fromNullishOr(context.source.syntax)),
          Arr.flatMap(syntaxNodesOf),
          Arr.filter(({ type }) => type === "plain_scalar"),
        );
        for (const { start, end, text } of nodes) {
          const { line, column } = context.source.positionOf(start);
          context.report({ message: text, line, column, fix: { start, end, text: `'${text}'` } });
        }
      },
    }),
    root: defineRule({
      meta: { description: "Reports the lines and where the document starts", kinds: ["workflow"] },
      check: (context) => {
        const { line, column } = context.source.yaml ?? { line: TOP, column: TOP };
        context.report({ message: Arr.join(context.source.lines, "|"), line, column });
      },
    }),
  },
});

const placesIn = (findings: readonly Omit<Finding, "file">[]): readonly Omit<Finding, "file">[] =>
  pipe(findings, Arr.map(Struct.pick(["rule", "line", "column", "message", "fix"])));

const outsideWith = (rule: string): Fu4Config => ({
  plugins: { outside },
  rules: { [`outside/${rule}`]: "error" },
});

const shownIn = (findings: readonly Finding[]): readonly (readonly [string, string])[] =>
  pipe(
    findings,
    Arr.map(({ file, message }) => [file, message] as const),
  );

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

test("gives rules the project's files, script and YAML parsing and Effect results", () =>
  Effect.gen(function* context() {
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE, "notes.txt": "hello" },
      configWith({
        "example/reads-project": "error",
        "example/parses-script": "error",
        "example/parses-yaml": "error",
        "example/effect-rule": "error",
      }),
    );

    expect(messagesOf(findings)).toStrictEqual(["fetched true", "from effect", "hello", "program"]);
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

test("reports a rule that throws, what it found before that, and what the other rules find", () =>
  Effect.gen(function* crash() {
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE, [OTHER]: SOURCE },
      configWith({
        "example/crashes": "error",
        "example/effect-crashes": "error",
        "example/first-key": "error",
      }),
    );
    const stopped = "the rule stopped with an error and did not check the whole file: Error:";
    const inEachFile = [
      ["example/crashes", `${stopped} boom`],
      ["example/effect-crashes", "found before the error"],
      ["example/effect-crashes", `${stopped} later boom`],
      ["example/first-key", "on"],
    ];

    expect(
      pipe(
        [WORKFLOW, OTHER],
        Arr.map((path) =>
          pipe(
            findings,
            Arr.filter(({ file }) => file === path),
            Arr.map(({ rule, message }) => [rule, message]),
            Arr.sortBy(Order.mapInput(Str.Order, ([rule = ""]: readonly string[]) => rule)),
          ),
        ),
      ),
    ).toStrictEqual([inEachFile, inEachFile]);
  }).pipe(services.runPromise));

test.each([
  { about: "adds the docs of the rule to a message", message: "wrong", shown: `wrong (${DOCS})` },
  {
    about: "leaves a message that names the docs already as it is",
    message: `see ${DOCS}`,
    shown: `see ${DOCS}`,
  },
])("$about", ({ message, shown }) =>
  Effect.gen(function* documented() {
    const says = defineRule({
      meta: { description: "Says it", kinds: ["workflow"], docs: DOCS },
      check: ({ report }) => {
        report({ message, line: TOP, column: TOP });
      },
    });
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE },
      { plugins: { docs: definePlugin({ rules: { says } }) }, rules: { "docs/says": "error" } },
    );

    expect(messagesOf(findings)).toStrictEqual([shown]);
  }).pipe(services.runPromise),
);

test("gives a YAML node the offsets that a fix replaces", () =>
  Effect.gen(function* spans() {
    const texts = defineRule({
      meta: { description: "Reports the text of every scalar", kinds: ["workflow"] },
      check: ({ source, report }) => {
        for (const { kind, start, end, line, column } of pipe(
          Arr.fromNullishOr(source.yaml),
          Arr.flatMap(nodesOf),
        )) {
          if (kind === "scalar") {
            const message = Str.slice(start, end)(source.text);
            report({ message, line, column, fix: { start, end, text: "" } });
          }
        }
      },
    });
    const text = 'env: { "😀": "a", FOO: b c } # d\non: |\n  e\n\n  f\n\njobs: g\n';
    const diagnostics = yield* lintText({
      root: ".",
      path: WORKFLOW,
      text,
      config: {
        plugins: { yaml: definePlugin({ rules: { texts } }) },
        rules: { "yaml/texts": "error" },
      },
    });

    expect(
      pipe(
        diagnostics,
        Arr.map(({ message }) => message),
      ),
    ).toStrictEqual(["env", '"😀"', '"a"', "FOO", "b c", "on", "|\n  e\n\n  f", "jobs", "g"]);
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

test("counts the column of a YAML node in the units of positionOf", () =>
  Effect.gen(function* columns() {
    const diagnostics = yield* lintText({
      root: ".",
      path: WORKFLOW,
      text: AFTER_EMOJI,
      config: { extends: [outsideWith("key-by-node"), outsideWith("key-by-offset")] },
    });

    expect(
      pipe(
        diagnostics,
        Arr.map(({ rule, line, column }) => `${rule} ${line}:${column}`),
      ),
    ).toStrictEqual(["outside/key-by-node 1:19", "outside/key-by-offset 1:19"]);
  }).pipe(services.runPromise));

test("stops when the settings name a plugin that the config does not have", () =>
  Effect.gen(function* misnamed() {
    const config: Fu4Config = {
      extends: [outsideWith("setting"), { settings: { outside: true, outsdie: true } }],
      settings: { chosen: true },
    };
    const command = yield* lintFiles({ [WORKFLOW]: SOURCE }, config).pipe(Effect.flip);
    const text = yield* lintText({ root: ".", path: WORKFLOW, text: SOURCE, config }).pipe(
      Effect.flip,
    );

    expect(command.message).toBe("fu4: settings の名前が plugins に無い\n  outsdie\n  chosen");
    expect(text.message).toBe(command.message);
  }).pipe(services.runPromise));

const refusalOf = Effect.fn(function* refusalOf(config: Fu4Config) {
  const command = yield* lintFiles({}, config).pipe(Effect.flip);
  const text = yield* lintText({ root: ".", path: WORKFLOW, text: SOURCE, config }).pipe(
    Effect.flip,
  );

  expect(text.message).toBe(command.message);

  return command.message;
});

test.each([
  { without: "that names no kinds", meta: { description: "Quiet" } },
  { without: "whose kinds are empty", meta: { description: "Quiet", kinds: [] } },
  { without: "whose kinds fu4 does not know", meta: { description: "Quiet", kinds: ["actions"] } },
])("stops at a rule of a JavaScript plugin $without", ({ meta }) =>
  Effect.gen(function* kindless() {
    const written = { plugins: { js: { rules: { quiet: { meta, check: Fn.constVoid } } } } };
    const config = yield* Schema.decodeEffect(linter.settings)(written);
    const message = yield* refusalOf({ extends: [outsideWith("kind"), config] });

    expectTypeOf<Omit<Rule["meta"], "kinds">>().not.toExtend<Rule["meta"]>();

    expect(message).toBe(
      "fu4: meta.kinds に workflow、action、dependabot、pre-commit のどれも無いルールがある\n  js/quiet",
    );
  }).pipe(services.runPromise),
);

/** @hime5 fu4.test.lint.needy-refusal */
const NEEDY_REFUSAL =
  "fu4: 設定が足りないか間違っていて、動けないルールがある。書いてあるとおりに直す\n  outside/needy: settings: { outside: { names: [...] } }";

test.each([
  { written: "for every file", config: outsideWith("needy") },
  {
    written: "for some files",
    config: {
      plugins: { outside },
      overrides: [{ files: ["ci.yml"], rules: { "outside/needy": "error" } }],
    } satisfies Fu4Config,
  },
])("stops before linting at a rule turned on $written without what it needs", ({ config }) =>
  Effect.gen(function* needy() {
    const message = yield* refusalOf(config);

    expect(message).toBe(NEEDY_REFUSAL);
  }).pipe(services.runPromise),
);

test("runs a rule that has what it needs, and lets a rule that is off need anything", () =>
  Effect.gen(function* satisfied() {
    const files = { [WORKFLOW]: SOURCE };
    const needy = outsideWith("needy");
    const given = yield* lintFiles(files, {
      extends: [needy, { settings: { outside: { names: ["a"] } } }],
    });
    const off = yield* lintFiles(files, { extends: [needy], rules: { "outside/needy": "off" } });

    expect(messagesOf(given)).toStrictEqual(["needy"]);
    expect(messagesOf(off)).toStrictEqual([]);
  }).pipe(services.runPromise));

test("reads a file as the kind that its place has for GitHub", () =>
  Effect.gen(function* kinds() {
    const findings = yield* lintFiles(
      {
        ".github/workflows/action.yml": SOURCE,
        ".github/workflows/action.yaml": SOURCE,
        ".github/workflows/setup/action.yml": "name: setup\n",
        ".github/dependabot.yml": "version: 2\n",
        ".pre-commit-config.yaml": "repos: []\n",
        ".pre-commit-hooks.yaml": "[]\n",
        "action.yaml": "name: top\n",
        [WORKFLOW]: SOURCE,
      },
      outsideWith("kind"),
    );

    expect(Record.fromEntries(shownIn(findings))).toStrictEqual({
      ".github/workflows/action.yml": "workflow",
      ".github/workflows/action.yaml": "workflow",
      ".github/workflows/setup/action.yml": "action",
      ".github/dependabot.yml": "dependabot",
      ".pre-commit-config.yaml": "pre-commit",
      ".pre-commit-hooks.yaml": "pre-commit",
      "action.yaml": "action",
      [WORKFLOW]: "workflow",
    });
  }).pipe(services.runPromise));

test("starts a later phase when every rule of the earlier one is over", () =>
  Effect.gen(function* phases() {
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE },
      { extends: [outsideWith("later-phase"), outsideWith("waits")] },
    );

    expect(messagesOf(findings)).toStrictEqual(["true"]);
  }).pipe(services.runPromise));

test("keeps what a rule remembers under the project from reaching another file", () =>
  Effect.gen(function* perFile() {
    const findings = yield* lintFiles(
      { [WORKFLOW]: SOURCE, [OTHER]: SOURCE },
      outsideWith("first-of-project"),
    );

    expect(shownIn(findings)).toStrictEqual([
      [WORKFLOW, "first"],
      [OTHER, "first"],
    ]);
  }).pipe(services.runPromise));

test.each(["root", "exists", "read", "parse"])(
  "stops a rule that uses the project's %s without declaring it",
  (member) =>
    Effect.gen(function* refused() {
      const findings = yield* lintFiles(
        { [WORKFLOW]: SOURCE, [NOTES]: "hello" },
        outsideWith(member),
      );
      const [message] = messagesOf(findings);

      expect(findings).toMatchObject([{ rule: `outside/${member}`, file: WORKFLOW }]);
      expect(message).toContain("meta.readsOtherFiles");
    }).pipe(services.runPromise),
);

test(
  "gives lintText the findings that the command has for the same file",
  () =>
    Effect.gen(function* alike() {
      const config: Fu4Config = {
        extends: [outsideWith("kind"), outsideWith("setting"), { settings: { outside: true } }],
        plugins: { rs: nativePlugin(NATIVE) },
        rules: { "rs/workflow-name": "error" },
      };
      const command = yield* lintFiles({ [WORKFLOW]: SOURCE }, config);
      const text = yield* lintText({ root: ".", path: WORKFLOW, text: SOURCE, config });

      expect(
        pipe(
          command,
          Arr.map(({ rule }) => rule),
        ),
      ).toStrictEqual(["outside/setting", "rs/workflow-name", "outside/kind"]);
      expect(
        pipe(
          text,
          Arr.map(({ rule, path, line, column, message }) => [rule, path, line, column, message]),
        ),
      ).toStrictEqual(
        pipe(
          command,
          Arr.map(({ rule, file, line, column, message }) => [rule, file, line, column, message]),
        ),
      );
    }).pipe(services.runPromise),
  NATIVE_TIMEOUT,
);

test("finds the same with a byte order mark in front of the text", () =>
  Effect.gen(function* marked() {
    const config: Fu4Config = {
      plugins: { places },
      rules: { "places/scalars": "error", "places/root": "error" },
    };
    const text = `\uFEFF${SOURCE}`;
    const plain = yield* lintFiles({ [WORKFLOW]: SOURCE }, config);
    const file = yield* lintFiles({ [WORKFLOW]: text }, config);
    const diagnostics = yield* lintText({ root: ".", path: WORKFLOW, text, config });

    expect(placesIn(file)).toStrictEqual(placesIn(plain));
    expect(placesIn(diagnostics)).toStrictEqual(placesIn(plain));
  }).pipe(services.runPromise));

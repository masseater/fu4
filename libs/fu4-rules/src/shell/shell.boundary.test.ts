import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { testRepository } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  Effect,
  FileSystem,
  ManagedRuntime,
  Option,
  Path,
  Record as Rec,
  Result,
  String as Str,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { defineRule, SCRIPT_LANGUAGE } from "#/fu4.ts";
import type { Fu4Config } from "#/fu4.ts";

import { CODES, checkShell, messageOf, parseableScript } from "./index.ts";
import type { Finding } from "./index.ts";

/** @hime5 fu4-rules.test.shell.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.shell.corpus */
const CORPUS = "fixtures/shellcheck";

/** @hime5 fu4-rules.test.shell.upstream */
const UPSTREAM = "fixtures/shellcheck-upstream";

/** @hime5 fu4-rules.test.shell.script-extension */
const SCRIPT = ".in";

/** @hime5 fu4-rules.test.shell.minimum-scripts */
const MINIMUM_SCRIPTS = 300;

/** @hime5 fu4-rules.test.shell.minimum-upstream */
const MINIMUM_UPSTREAM = 100;

/** @hime5 fu4-rules.test.shell.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 fu4-rules.test.shell.implemented */
const IMPLEMENTED = new Set(
  pipe(
    Rec.values(CODES),
    Arr.map((code) => `SC${String(code.number)}`),
  ),
);

/** @hime5 fu4-rules.test.shell.stopped */
const STOPPED = new Set(["SC1072", "SC1088"]);

/** @hime5 fu4-rules.test.shell.unreadable */
const UNREADABLE = "unreadable";

const rendered = (finding: Finding): string => {
  const code = CODES[finding.code];
  return `SC${String(code.number)}:${code.level}:${String(finding.line)}:${String(finding.column)}: ${messageOf(finding)}`;
};

const scriptIn = (settings: Readonly<Record<string, unknown>>): string =>
  pipe(
    Rec.get(settings, "probe"),
    Option.filter(Str.isString),
    Option.getOrElse(() => ""),
  );

/** @hime5 fu4-rules.test.shell.probe */
const probe = defineRule({
  meta: {
    description: "Runs the shell checker on the script in the settings",
    kinds: ["workflow"],
  },
  check: (context) => {
    const parsed = context.parseScript(
      SCRIPT_LANGUAGE.bash,
      parseableScript(scriptIn(context.settings)),
    );
    const messages = Result.match(checkShell(parsed), {
      onFailure: () => [UNREADABLE],
      onSuccess: Arr.map(rendered),
    });
    for (const message of messages) {
      context.report({ line: 1, column: 1, message });
    }
  },
});

type Repository = Effect.Success<ReturnType<typeof testRepository<Fu4Config>>>;

const configOf = (script: string): Fu4Config => ({
  plugins: { probe: { rules: { probe } } },
  rules: { "probe/probe": "error" },
  settings: { probe: script },
});

const sortedLines = (lines: readonly string[]): readonly string[] => Arr.sort(lines, Str.Order);

const wanted = (line: string): Option.Option<string> => {
  const [code] = Str.split(":")(line);
  if (STOPPED.has(code)) {
    return Option.some(UNREADABLE);
  }
  return Option.liftPredicate(line, () => IMPLEMENTED.has(code));
};

const recorded = (text: string): readonly string[] =>
  sortedLines(pipe(Str.split("\n")(text), Arr.map(wanted), Arr.getSomes));

/** @hime5 fu4-rules.test.shell.here */
const here = Effect.gen(function* here() {
  const path = yield* Path.Path;
  const file = yield* path.fromFileUrl(new URL(import.meta.url));
  return path.dirname(file);
});

const compare = Effect.fn(function* compare({ lint }: Repository, dir: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const script = yield* fileSystem.readFileString(path.join(dir, name));
  const out = `${path.basename(name, SCRIPT)}.out`;
  const expected = yield* fileSystem.readFileString(path.join(dir, out));
  const found = yield* lint(configOf(script));
  const have = pipe(
    found,
    Arr.map((diagnostic) => diagnostic.message),
  );
  return { name, want: recorded(expected), have: sortedLines(have) };
});

const differs = (outcome: {
  readonly want: readonly string[];
  readonly have: readonly string[];
}): boolean => !Arr.makeEquivalence(Str.Equivalence)(outcome.want, outcome.have);

const corpusOutcomes = Effect.fn(function* corpusOutcomes(directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const base = yield* here;
  const dir = path.join(base, directory);
  const entries = yield* fileSystem.readDirectory(dir);
  const isScript = Str.endsWith(".in");
  const scripts = sortedLines(pipe(entries, Arr.filter(isScript)));
  const repository = yield* testRepository(fu4(), { ".github/workflows/test.yaml": "" });
  const outcomes = yield* Effect.forEach(
    scripts,
    (name) => compare(repository, dir, name),
    SEQUENTIAL,
  );
  return { scripts: scripts.length, differing: pipe(outcomes, Arr.filter(differs)) };
}, Effect.scoped);

test("matches shellcheck on its recorded corpus", () =>
  Effect.gen(function* recordedCorpus() {
    const { scripts, differing } = yield* corpusOutcomes(CORPUS);

    expect(scripts).toBeGreaterThan(MINIMUM_SCRIPTS);
    expect(differing).toStrictEqual([]);
  }).pipe(services.runPromise));

test("matches shellcheck on the scripts of its own unit tests", () =>
  Effect.gen(function* upstream() {
    const { scripts, differing } = yield* corpusOutcomes(UPSTREAM);

    expect(scripts).toBeGreaterThan(MINIMUM_UPSTREAM);
    expect(differing).toStrictEqual([]);
  }).pipe(services.runPromise));

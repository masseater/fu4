import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { defineRule, fu4 } from "@r_masseater/fu4";
import type { Fu4Config } from "@r_masseater/fu4-rule-kit/engine";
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

import { CODES } from "#/codes/index.ts";

import { shellcheck } from "./shell.ts";

/** @hime5 fu4-bash-checks.test.shell.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-bash-checks.test.shell.corpus */
const CORPUS = "../fixtures/shellcheck";

/** @hime5 fu4-bash-checks.test.shell.upstream */
const UPSTREAM = "../fixtures/shellcheck-upstream";

/** @hime5 fu4-bash-checks.test.shell.script-extension */
const SCRIPT = ".in";

/** @hime5 fu4-bash-checks.test.shell.minimum-scripts */
const MINIMUM_SCRIPTS = 300;

/** @hime5 fu4-bash-checks.test.shell.minimum-upstream */
const MINIMUM_UPSTREAM = 100;

/** @hime5 fu4-bash-checks.test.shell.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 fu4-bash-checks.test.shell.implemented */
const IMPLEMENTED = new Set(
  pipe(
    Rec.values(CODES),
    Arr.map((code) => `SC${String(code.number)}`),
  ),
);

/** @hime5 fu4-bash-checks.test.shell.stopped */
const STOPPED = new Set(["SC1072", "SC1088"]);

/** @hime5 fu4-bash-checks.test.shell.unreadable */
const UNREADABLE = "unreadable";

const scriptIn = (settings: Readonly<Record<string, unknown>>): string =>
  pipe(
    Rec.get(settings, "probe"),
    Option.filter(Str.isString),
    Option.getOrElse(() => ""),
  );

/** @hime5 fu4-bash-checks.test.shell.probe */
const probe = defineRule({
  meta: {
    description: "Runs the shell checker on the script in the settings",
    kinds: ["workflow"],
  },
  check: (context) => {
    const messages = Result.match(shellcheck(context.parseScript)(scriptIn(context.settings)), {
      onFailure: () => [UNREADABLE],
      onSuccess: Arr.map(({ message }) => message),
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

/** @hime5 fu4-bash-checks.test.shell.here */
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

const branches = (comment: string): string =>
  `if true; then\n${comment}\n  y=1\n${comment}\n  echo a >> f\n  echo b >> f\n  echo c >> f\nelif true; then\n${comment}\n  y=2\nelse\n  y=3\nfi\necho $y $z\n`;

const messagesOf = Effect.fn(function* messagesOf(script: string) {
  const repository = yield* testRepository(fu4(), { ".github/workflows/test.yaml": "" });
  const found = yield* repository.lint(configOf(script));
  return sortedLines(
    pipe(
      found,
      Arr.map((diagnostic) => Arr.headNonEmpty(Str.split(":")(diagnostic.message))),
    ),
  );
}, Effect.scoped);

test("reads the body of a branch the same with comments after then", () =>
  Effect.gen(function* commented() {
    const plain = yield* messagesOf(branches(""));
    const withComments = yield* messagesOf(branches("  # note"));

    expect(plain).toStrictEqual(["SC2086", "SC2129"]);
    expect(withComments).toStrictEqual(plain);
  }).pipe(services.runPromise));

/** @hime5 fu4-bash-checks.test.shell.comment-places */
const COMMENT_PLACES: Readonly<Record<string, readonly string[]>> = {
  "n=5\ntest -f a &&\n#\necho $n\n": [],
  "n=5\ntest -f a &&\n#\nn='a b'\necho $n\n": ["SC2086"],
  "n=5\ntest -f a ||\n#\nn='a b'\necho $n\n": ["SC2086"],
  "rm $(\n#\nseq 1 2\n)\n": [],
  'echo "$(\n#\ndate\n)"\n': ["SC2005"],
};

test.each(Rec.toEntries(COMMENT_PLACES))(
  "a comment between commands changes no finding: %j",
  (script, codes) =>
    Effect.gen(function* commented() {
      const plain = yield* messagesOf(Str.replace("#\n", "")(script));
      const withComment = yield* messagesOf(script);

      expect(plain).toStrictEqual(codes);
      expect(withComment).toStrictEqual(codes);
    }).pipe(services.runPromise),
);

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { defineRule, fu4 } from "@r_masseater/fu4";
import type { Fu4Config } from "@r_masseater/fu4-rule-kit/engine";
import { AS_RECORDED, fixtureText, verdictOf } from "@r_masseater/fu4-upstream-cases/cases";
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

const compare = Effect.fn(function* compare({ lint }: Repository, directory: string, name: string) {
  const script = yield* fixtureText(import.meta.url, `${directory}/${name}${SCRIPT}`);
  const expected = yield* fixtureText(import.meta.url, `${directory}/${name}.out`);
  const found = yield* lint(configOf(script));
  const have = pipe(
    found,
    Arr.map((diagnostic) => diagnostic.message),
  );
  return { id: name, want: recorded(expected), have: sortedLines(have) };
});

const corpusOutcomes = Effect.fn(function* corpusOutcomes(directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(new URL(directory, import.meta.url).pathname);
  const scripts = pipe(
    entries,
    Arr.filter(Str.endsWith(SCRIPT)),
    Arr.map((entry) => path.basename(entry, SCRIPT)),
  );
  const repository = yield* testRepository(fu4(), { ".github/workflows/test.yaml": "" });
  return yield* Effect.forEach(
    sortedLines(scripts),
    (name) => compare(repository, directory, name),
    SEQUENTIAL,
  );
}, Effect.scoped);

test("matches shellcheck on its recorded corpus", () =>
  Effect.gen(function* recordedCorpus() {
    const outcomes = yield* corpusOutcomes(CORPUS);

    expect(outcomes.length).toBeGreaterThan(MINIMUM_SCRIPTS);
    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

test("matches shellcheck on the scripts of its own unit tests", () =>
  Effect.gen(function* upstream() {
    const outcomes = yield* corpusOutcomes(UPSTREAM);

    expect(outcomes.length).toBeGreaterThan(MINIMUM_UPSTREAM);
    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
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

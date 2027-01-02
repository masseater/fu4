import { groupOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, String as Str, pipe } from "effect";

/** @hime5 fu4-upstream-cases.cases.snapshot-start-index */
const START = 0;

/** @hime5 fu4-upstream-cases.cases.snapshot-rust-function-pattern */
const FUNCTION = /\nfn (?<name>\w+)\(\)/gu;

/** @hime5 fu4-upstream-cases.cases.snapshot-snapshot-assert-marker */
const ASSERT = "insta::assert_snapshot!(";

/** @hime5 fu4-upstream-cases.cases.snapshot-snapshot-literal-pattern */
const SNAPSHOT = /@(?<raw>r#*)?"/u;

/** @hime5 fu4-upstream-cases.cases.snapshot-literal-pattern */
const LITERAL = /^(?<raw>r#*)?"/u;

/** @hime5 fu4-upstream-cases.cases.snapshot-variable-pattern */
const VARIABLE = /let (?<name>\w+) = /gu;

/** @hime5 fu4-upstream-cases.cases.snapshot-variable-name-pattern */
const VARIABLE_NAME = /^&?(?<name>\w+)/u;

/** @hime5 fu4-upstream-cases.cases.snapshot-added-file-pattern */
const ADDED_FILE = /\.add_file\(\s*"(?<path>[^"]+)",\s*/gu;

/** @hime5 fu4-upstream-cases.cases.snapshot-diff-pattern */
const DIFF = /\.diff\(\s*"(?<path>[^"]+)"/u;

/** @hime5 fu4-upstream-cases.cases.snapshot-input-pattern */
const INPUT = /\.input\(\s*input_under_test\(\s*"(?<path>[^"]+)"/gu;

/** @hime5 fu4-upstream-cases.cases.snapshot-config-pattern */
const CONFIG = /\.config\(\s*input_under_test\(\s*"(?<path>[^"]+)"/u;

/** @hime5 fu4-upstream-cases.cases.snapshot-args-pattern */
const ARGS = /\.args\(\[(?<list>[^\]]*)\]\)/gu;

/** @hime5 fu4-upstream-cases.cases.snapshot-quoted-pattern */
const QUOTED = /"(?<text>[^"]*)"/gu;

/** @hime5 fu4-upstream-cases.cases.snapshot-finding-header-pattern */
const HEADER = /^\s*(?:error|warning|help|info)\[(?<ident>[\w-]+)\]:/u;

/** @hime5 fu4-upstream-cases.cases.snapshot-finding-location-pattern */
const ARROW = /^\s*-->\s+(?<path>\S+):(?<line>\d+):(?<column>\d+)\s*$/u;

/** @hime5 fu4-upstream-cases.cases.snapshot-input-placeholder */
const INPUT_MARK = "@@INPUT@@";

/** @hime5 fu4-upstream-cases.cases.snapshot-slash */
const SLASH = "/";

/** @hime5 fu4-upstream-cases.cases.snapshot-escape-pattern */
const ESCAPE = /\\(?<char>.)/gsu;

/** @hime5 fu4-upstream-cases.cases.snapshot-raw-prefix-length */
const PREFIX = 1;

/** @hime5 fu4-upstream-cases.cases.character-width */
const CHARACTER_WIDTH = 1;

/** @hime5 fu4-upstream-cases.cases.following-line */
const FOLLOWING_LINE = 1;

/** @hime5 fu4-upstream-cases.cases.following-function */
const FOLLOWING_FUNCTION = 1;

/** @hime5 fu4-upstream-cases.cases.before-asserts */
const BEFORE_ASSERTS = 1;

/** @hime5 fu4-upstream-cases.cases.snapshot-invocation */
export interface Invocation {
  readonly inputs: readonly string[];
  readonly config: Option.Option<string>;
  readonly args: readonly string[];
  readonly unsupported: readonly string[];
}

/** @hime5 fu4-upstream-cases.cases.snapshot-fixed-file */
export interface FixedFile {
  readonly path: string;
  readonly before: string;
  readonly diff: string;
}

/** @hime5 fu4-upstream-cases.cases.snapshot-snapshot-case */
export interface SnapshotCase {
  readonly id: string;
  readonly invocation: Invocation;
  readonly expected: readonly string[];
  readonly fixes: Option.Option<FixedFile>;
}

const groupsOf = (pattern: RegExp, text: string, group: string): readonly string[] =>
  pipe(
    Arr.fromIterable(Str.matchAll(pattern)(text)),
    Arr.flatMap((match) => Option.toArray(groupOf(group)(match))),
  );

export const firstGroup = (pattern: RegExp, text: string, group: string): Option.Option<string> =>
  groupOf(group)(pattern.exec(text));

/** @hime5 fu4-upstream-cases.cases.snapshot-unsupported-features */
const UNSUPPORTED: readonly (readonly [string, string])[] = [
  [".diff(", "fix"],
  ["workspace.path()", "workspace"],
  ["NetworkMode::AssertOnline", "online"],
  ["OutputMode::", "output"],
  ["expects_failure(", "failure"],
  [".stdin(", "stdin"],
  ['"dependabot-cooldown/configs/', "a cooldown that fu4 refuses"],
  ['"forbidden-uses/configs/', "policies for unpinned-uses, which fu4 does not take"],
  ['"known-vulnerable-actions/configs/', "a setting that fu4 does not take"],
  ['"secrets-outside-env/configs/', "a setting that fu4 does not take"],
  ['"unpinned-uses/configs/', "a setting that fu4 does not take"],
];

const unsupportedIn = (chain: string): readonly string[] =>
  pipe(
    UNSUPPORTED,
    Arr.filter(([needle]) => Str.includes(needle)(chain)),
    Arr.map(([, reason]) => reason),
  );

const invocationOf = (chain: string): Invocation => ({
  inputs: groupsOf(INPUT, chain, "path"),
  config: firstGroup(CONFIG, chain, "path"),
  args: pipe(
    groupsOf(ARGS, chain, "list"),
    Arr.flatMap((list) => groupsOf(QUOTED, list, "text")),
  ),
  unsupported: unsupportedIn(chain),
});

const quotedEnd = (text: string, start: number): number => {
  let at = start;
  while (at < text.length && text[at] !== '"') {
    at += Number(text[at] === "\\") + CHARACTER_WIDTH;
  }
  return at;
};

/** @hime5 fu4-upstream-cases.cases.snapshot-literal */
interface Literal {
  readonly chain: string;
  readonly body: string;
}

const rawBody = (chunk: string, start: number, hashes: string): string =>
  Option.match(Str.indexOf(`"${hashes}`)(Str.slice(start)(chunk)), {
    onNone: () => Str.slice(start)(chunk),
    onSome: (length) => Str.slice(start, start + length)(chunk),
  });

const quotedBody = (chunk: string, start: number): string =>
  Str.replaceAll(ESCAPE, "$<char>")(Str.slice(start, quotedEnd(chunk, start))(chunk));

const literalIn = (chunk: string, pattern: RegExp): Option.Option<Literal> =>
  pipe(
    Option.fromNullishOr(pattern.exec(chunk)),
    Option.map((match) => {
      const start = match.index + match[START].length;
      const body = Option.match(groupOf("raw")(match), {
        onNone: () => quotedBody(chunk, start),
        onSome: (raw) => rawBody(chunk, start, Str.slice(PREFIX)(raw)),
      });
      return { chain: Str.slice(START, match.index)(chunk), body };
    }),
  );

const pathKey = (path: string): string => {
  if (!Str.startsWith(INPUT_MARK)(path)) {
    return path;
  }
  const rest = Str.slice(INPUT_MARK.length)(path);
  if (Str.startsWith(SLASH)(rest)) {
    return Str.slice(SLASH.length)(rest);
  }
  return rest;
};

const lineAt = (lines: readonly string[], index: number): string =>
  Option.getOrElse(Arr.get(lines, index), () => "");

const findingAt = (lines: readonly string[], index: number): Option.Option<string> =>
  Option.gen(function* finding() {
    const header = yield* Option.fromNullishOr(HEADER.exec(lineAt(lines, index)));
    const arrow = yield* Option.fromNullishOr(ARROW.exec(lineAt(lines, index + FOLLOWING_LINE)));
    const ident = yield* groupOf("ident")(header);
    const path = yield* groupOf("path")(arrow);
    const line = yield* groupOf("line")(arrow);
    const column = yield* groupOf("column")(arrow);
    return `${pathKey(path)}:${line}:${column} ${ident}`;
  });

const findingsIn = (body: string): readonly string[] => {
  const lines = Str.split("\n")(body);
  const found = pipe(
    Arr.makeBy(lines.length, (index) => findingAt(lines, index)),
    Arr.flatMap(Option.toArray),
  );
  return Arr.sort(found, Str.Order);
};

const afterNamed =
  (pattern: RegExp, group: string) =>
  (text: string, wanted: string): Option.Option<string> =>
    pipe(
      Arr.fromIterable(Str.matchAll(pattern)(text)),
      Arr.findFirst((match) => Option.contains(groupOf(group)(match), wanted)),
      Option.map((match) => Str.slice((match.index ?? START) + match[START].length)(text)),
    );

const literalAt = (text: string): Option.Option<string> =>
  pipe(
    literalIn(text, LITERAL),
    Option.map(({ body }) => body),
  );

const variableAt =
  (body: string) =>
  (text: string): Option.Option<string> =>
    pipe(
      firstGroup(VARIABLE_NAME, text, "name"),
      Option.flatMap((name) => afterNamed(VARIABLE, "name")(body, name)),
      Option.flatMap(literalAt),
    );

const addedFile = (body: string, path: string): Option.Option<string> =>
  pipe(
    afterNamed(ADDED_FILE, "path")(body, path),
    Option.flatMap((text) =>
      pipe(
        literalAt(text),
        Option.orElse(() => variableAt(body)(text)),
      ),
    ),
  );

const fixedFileIn = (body: string, literal: Literal): Option.Option<FixedFile> =>
  Option.gen(function* fixedFile() {
    const path = yield* firstGroup(DIFF, literal.chain, "path");
    const before = yield* addedFile(body, path);
    return { path, before, diff: literal.body };
  });

const functionsIn = (source: string): readonly (readonly [string, string])[] => {
  const starts = Arr.fromIterable(Str.matchAll(FUNCTION)(source));
  return pipe(
    starts,
    Arr.map((match, index) => {
      const begin = match.index;
      const end = Option.match(Arr.get(starts, index + FOLLOWING_FUNCTION), {
        onNone: () => source.length,
        onSome: (next) => next.index,
      });
      const name = Option.getOrElse(groupOf("name")(match), () => "");
      return [name, Str.slice(begin, end)(source)] as const;
    }),
  );
};

const casesOfFunction =
  (file: string) =>
  ([name, body]: readonly [string, string]): readonly SnapshotCase[] =>
    pipe(
      Arr.drop(Str.split(ASSERT)(body), BEFORE_ASSERTS),
      Arr.flatMap((chunk) => Option.toArray(literalIn(chunk, SNAPSHOT))),
      Arr.map((literal, index) => ({
        id: `${file}::${name}#${String(index)}`,
        invocation: invocationOf(literal.chain),
        expected: findingsIn(literal.body),
        fixes: fixedFileIn(body, literal),
      })),
    );

export const casesIn =
  (file: string) =>
  (source: string): readonly SnapshotCase[] =>
    pipe(functionsIn(source), Arr.flatMap(casesOfFunction(file)));

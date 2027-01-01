import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";
import { array, constantFrom, integer, record, string } from "fast-check";

import { pathMatch } from "./match.ts";
import type { InvalidGlob } from "./scanner.ts";
import { validatePath, validateRef } from "./validate.ts";

/** @hime5 fu4-actionlint-rules.test.glob.runs */
const RUNS = 400;

/** @hime5 fu4-actionlint-rules.test.glob.one */
const ONE = 1;

/** @hime5 fu4-actionlint-rules.test.glob.start */
const START = 0;

/** @hime5 fu4-actionlint-rules.test.glob.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 fu4-actionlint-rules.test.glob.matched */
const MATCHED = "matched";

/** @hime5 fu4-actionlint-rules.test.glob.columns */
const COLUMNS = "columns";

/** @hime5 fu4-actionlint-rules.test.glob.token */
interface Token {
  readonly glob: string;
  readonly regexp: string;
}

/** @hime5 fu4-actionlint-rules.test.glob.tokens */
const TOKENS = {
  star: { glob: "*", regexp: "[^/]*" },
  one: { glob: "?", regexp: "[^/]" },
  digit: { glob: "[0-9]", regexp: "[0-9]" },
  listed: { glob: "[ab-]", regexp: String.raw`[ab\-]` },
  closing: { glob: "[]x]", regexp: String.raw`[\]x]` },
  escaped: { glob: String.raw`\*`, regexp: String.raw`\*` },
  slash: { glob: "/", regexp: "/" },
  hyphen: { glob: "-", regexp: "-" },
  letter: { glob: "a", regexp: "a" },
  number: { glob: "3", regexp: "3" },
} as const satisfies Readonly<Record<string, Token>>;

type TokenName = keyof typeof TOKENS;

/** @hime5 fu4-actionlint-rules.test.glob.labelled */
interface Labelled {
  readonly tokens: readonly TokenName[];
  readonly label: string;
}

const patternOf = (tokens: readonly TokenName[], part: keyof Token): string =>
  pipe(
    tokens,
    Arr.map((token) => TOKENS[token][part]),
    Arr.join(""),
  );

/** @hime5 fu4-actionlint-rules.test.glob.token-arbitrary */
const token = constantFrom(...Rec.keys(TOKENS));

/** @hime5 fu4-actionlint-rules.test.glob.character-arbitrary */
const character = constantFrom("a", "b", "3", "-", "/", "*", "]", "x");

oracleProperty<Labelled, readonly Observation[]>({
  id: "fu4-rules.glob.path-match",
  owns: ["src/glob/match.ts#pathMatch"],
  law: {
    statement:
      "pathMatch matches the whole label: a star stands for any characters but a slash, a question mark for one of them, a class for one of the characters it lists, and a backslash takes the next character as it is.",
    authority: "https://pkg.go.dev/path#Match, which actionlint matches runner labels with",
    limits: "Classes that leave out the slash and are not negated.",
  },
  histories: {
    arbitrary: record({
      tokens: array(token, { maxLength: 5 }),
      label: string({ maxLength: 5, unit: character }),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: ({ tokens, label }) => [
    {
      checkpoint: MATCHED,
      value: new RegExp(`^${patternOf(tokens, "regexp")}$`, "u").test(label),
    },
  ],
  driver: ({ tokens, label }, observe) => {
    observe(MATCHED, pathMatch(patternOf(tokens, "glob"))(label));
  },
  check: (_plan, observations, expected) =>
    differs(MATCHED, "whole label", observations, expected) ?? pass,
});

/** @hime5 fu4-actionlint-rules.test.glob.filter */
interface Filter {
  readonly parts: readonly string[];
  readonly bad: string;
  readonly at: number;
}

const beforeBad = ({ parts, at }: Filter): string =>
  pipe(Arr.join(parts, "/"), Arr.fromIterable, Arr.take(at), Arr.join(""));

const refOf = (filter: Filter): string => {
  const before = beforeBad(filter);
  const after = Str.slice(before.length)(Arr.join(filter.parts, "/"));
  return `${before}${filter.bad}${after}`;
};

const columnsOf = (errors: readonly InvalidGlob[]): readonly number[] =>
  pipe(
    errors,
    Arr.map(({ column }) => column),
  );

/** @hime5 fu4-actionlint-rules.test.glob.part-arbitrary */
const part = constantFrom("main", "release", "**", "v*", "src", "x.ts", "🚀🚀", "é1");

/** @hime5 fu4-actionlint-rules.test.glob.parts-arbitrary */
const parts = array(part, { minLength: 1, maxLength: 4 });

oracleProperty<Filter, readonly Observation[]>({
  id: "fu4-rules.glob.ref-filter",
  owns: ["src/glob/validate.ts#validateRef"],
  law: {
    statement:
      "validateRef accepts names and stars joined by slashes, and reports each character that no ref name can have at its column in UTF-16 units.",
    authority: "https://git-scm.com/docs/git-check-ref-format",
    limits: "One bad character after the first or the second character.",
  },
  histories: {
    arbitrary: record({
      parts,
      bad: constantFrom("", " ", "~", "^", ":"),
      at: integer({ min: 1, max: 2 }),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (filter) => {
    if (filter.bad === "") {
      return [{ checkpoint: COLUMNS, value: [] }];
    }
    return [{ checkpoint: COLUMNS, value: [beforeBad(filter).length + ONE] }];
  },
  driver: (filter, observe) => {
    const errors = validateRef(refOf(filter));
    observe(COLUMNS, columnsOf(errors));
  },
  check: (_plan, observations, expected) =>
    differs(COLUMNS, "bad characters", observations, expected) ?? pass,
});

/** @hime5 fu4-actionlint-rules.test.glob.relative */
interface Relative {
  readonly start: string;
  readonly parts: readonly string[];
}

oracleProperty<Relative, readonly Observation[]>({
  id: "fu4-rules.glob.path-filter",
  owns: ["src/glob/validate.ts#validatePath"],
  law: {
    statement:
      "validatePath accepts names and stars joined by slashes, and rejects a path that starts with a dot segment at its start, also after an exclamation mark.",
    authority: "rule_glob.go of actionlint",
    limits: "Names without spaces.",
  },
  histories: {
    arbitrary: record({
      start: constantFrom("", "!", "./", "../", "!./", ".github/"),
      parts,
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: ({ start }) => {
    if (Arr.contains(["./", "../", "!./"], start)) {
      return [{ checkpoint: COLUMNS, value: [START] }];
    }
    return [{ checkpoint: COLUMNS, value: [] }];
  },
  driver: ({ start, parts: names }, observe) => {
    const errors = validatePath(`${start}${Arr.join(names, "/")}`);
    observe(COLUMNS, columnsOf(errors));
  },
  check: (_plan, observations, expected) =>
    differs(COLUMNS, "relative paths", observations, expected) ?? pass,
});

import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, String as Str, pipe } from "effect";
import { array, constantFrom, integer, record } from "fast-check";

import { validatePath, validateRef } from "./index.ts";
import type { InvalidGlob } from "./index.ts";

/** @hime5 fu4-actionlint-rules.test.glob.runs */
const RUNS = 400;

/** @hime5 fu4-actionlint-rules.test.glob.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-actionlint-rules.test.glob.columns-from-one */
const COLUMNS_FROM_ONE = 1;

/** @hime5 fu4-actionlint-rules.test.glob.start */
const START = 0;

/** @hime5 fu4-actionlint-rules.test.glob.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-actionlint-rules.test.glob.columns */
const COLUMNS = "columns";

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
  owns: ["src/workflow-rules/glob/validate.ts#validateRef"],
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
    return [{ checkpoint: COLUMNS, value: [beforeBad(filter).length + COLUMNS_FROM_ONE] }];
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
  owns: ["src/workflow-rules/glob/validate.ts#validatePath"],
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

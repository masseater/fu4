import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, String as Str, pipe } from "effect";
import { array, constantFrom, record } from "fast-check";

import { deprecatedCommandsIn } from "./deprecated-commands.ts";

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.runs */
const RUNS = 400;

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.lines-from-one */
const LINES_FROM_ONE = 1;

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.commands */
const COMMANDS = "commands";

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.path */
const PATH = "add-path";

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.spaces */
const SPACES: readonly string[] = [" ", "\t", "\n"];

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.names */
const NAMES: readonly string[] = ["foo", "a_-b", "Z"];

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.untrimmed-values */
const UNTRIMMED_VALUES: readonly string[] = ["bar", "\u00A0", "{x}::y"];

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.line */
interface Line {
  readonly command: string;
  readonly gap: string;
  readonly name: string;
  readonly value: string;
}

const written = ({ command, gap, name, value }: Line): string => {
  if (command === PATH) {
    return `echo ::${PATH}::${value}`;
  }
  return `echo "::${command}${gap}name=${name}::${value}`;
};

const isDeprecated = ({ command, gap, name, value }: Line): boolean =>
  Arr.contains(UNTRIMMED_VALUES, value) &&
  (command === PATH ||
    (command !== "warning" && Arr.contains(SPACES, gap) && Arr.contains(NAMES, name)));

const breaksIn = (text: string): number =>
  pipe(
    Str.split("")(text),
    Arr.filter((char) => char === "\n"),
    Arr.length,
  );

const lineOf = (script: string, offset: number): number =>
  breaksIn(Str.takeLeft(offset)(script)) + LINES_FROM_ONE;

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.placed */
interface Placed {
  readonly command: string;
  readonly line: number;
}

const deprecatedIn = (lines: readonly Line[]): readonly Placed[] =>
  pipe(
    lines,
    Arr.map((each, index) => ({
      each,
      line:
        LINES_FROM_ONE +
        index +
        breaksIn(pipe(lines, Arr.take(index), Arr.map(written), Arr.join(""))),
    })),
    Arr.filter(({ each }) => isDeprecated(each)),
    Arr.map(({ each, line }) => ({ command: each.command, line })),
  );

/** @hime5 fu4-actionlint-rules.test.deprecated-commands.line-arbitrary */
const line = record({
  command: constantFrom(PATH, "save-state", "set-output", "set-env", "warning"),
  gap: constantFrom(...SPACES, "\v", "\u00A0", ""),
  name: constantFrom(...NAMES, "a1", "_a", ""),
  value: constantFrom(...UNTRIMMED_VALUES, "", " x"),
});

oracleProperty<readonly Line[], readonly Observation[]>({
  id: "fu4-rules.deprecated-commands.commands",
  owns: ["src/workflow-rules/deprecated-commands/deprecated-commands.ts#deprecatedCommandsIn"],
  law: {
    statement: String.raw`deprecatedCommandsIn names every deprecated workflow command of a script in order: add-path with a value, and save-state, set-output and set-env with white space, a name of letters, underscores and hyphens that starts with a letter, and a value, and gives the line of each. White space is what \s means in Go, so a vertical tab and a no-break space are none.`,
    authority: "rule_deprecated_commands.go of actionlint",
    limits: "One command on each line.",
  },
  histories: {
    arbitrary: array(line, { maxLength: 4 }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (lines) => [{ checkpoint: COMMANDS, value: deprecatedIn(lines) }],
  driver: (lines, observe) => {
    const script = pipe(lines, Arr.map(written), Arr.join("\n"));
    observe(
      COMMANDS,
      pipe(
        deprecatedCommandsIn(script),
        Arr.map(({ command, offset }) => ({ command, line: lineOf(script, offset) })),
      ),
    );
  },
  check: (_lines, observations, expected) =>
    differs(COMMANDS, "deprecated commands", observations, expected) ?? pass,
});

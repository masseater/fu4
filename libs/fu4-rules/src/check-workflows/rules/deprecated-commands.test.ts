import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, pipe } from "effect";
import { array, constantFrom, record } from "fast-check";

import { commandsIn } from "./deprecated-commands.ts";

/** @hime5 fu4-rules.test.deprecated-commands.runs */
const RUNS = 400;

/** @hime5 fu4-rules.test.deprecated-commands.one */
const ONE = 1;

/** @hime5 fu4-rules.test.deprecated-commands.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 fu4-rules.test.deprecated-commands.commands */
const COMMANDS = "commands";

/** @hime5 fu4-rules.test.deprecated-commands.path */
const PATH = "add-path";

/** @hime5 fu4-rules.test.deprecated-commands.spaces */
const SPACES: readonly string[] = [" ", "\t", "\n"];

/** @hime5 fu4-rules.test.deprecated-commands.names */
const NAMES: readonly string[] = ["foo", "a_-b", "Z"];

/** @hime5 fu4-rules.test.deprecated-commands.values */
const VALUES: readonly string[] = ["bar", "\u00A0", "{x}::y"];

/** @hime5 fu4-rules.test.deprecated-commands.line */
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
  Arr.contains(VALUES, value) &&
  (command === PATH ||
    (command !== "warning" && Arr.contains(SPACES, gap) && Arr.contains(NAMES, name)));

const deprecatedIn = (lines: readonly Line[]): readonly string[] =>
  pipe(
    lines,
    Arr.filter(isDeprecated),
    Arr.map(({ command }) => command),
  );

/** @hime5 fu4-rules.test.deprecated-commands.line-arbitrary */
const line = record({
  command: constantFrom(PATH, "save-state", "set-output", "set-env", "warning"),
  gap: constantFrom(...SPACES, "\v", "\u00A0", ""),
  name: constantFrom(...NAMES, "a1", "_a", ""),
  value: constantFrom(...VALUES, "", " x"),
});

oracleProperty<readonly Line[], readonly Observation[]>({
  id: "fu4-rules.deprecated-commands.commands",
  owns: ["src/check-workflows/rules/deprecated-commands.ts#commandsIn"],
  law: {
    statement: String.raw`commandsIn names every deprecated workflow command of a script in order: add-path with a value, and save-state, set-output and set-env with white space, a name of letters, underscores and hyphens that starts with a letter, and a value. White space is what \s means in Go, so a vertical tab and a no-break space are none.`,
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
    observe(COMMANDS, commandsIn(script));
  },
  check: (_lines, observations, expected) =>
    differs(COMMANDS, "deprecated commands", observations, expected) ?? pass,
});

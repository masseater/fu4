import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { stepRule } from "#/check-workflows/step-rule.ts";
import { runOf } from "#/check-workflows/step.ts";
import { noop } from "#/check-workflows/workflow-rule.ts";
import type { Visitor } from "#/check-workflows/workflow-rule.ts";
import type { Rule } from "#/fu4.ts";
import { quote } from "#/text/index.ts";
import type { Step } from "#/workflow/index.ts";
import type { Text } from "#/yaml/index.ts";
import { positionIn } from "#/yamlpath/index.ts";

/** @hime5 fu4-rules.check-deprecated-commands.delimiter */
const DELIMITER = "::";

/** @hime5 fu4-rules.check-deprecated-commands.named-commands */
const NAMED_COMMANDS: readonly string[] = ["save-state", "set-output", "set-env"];

/** @hime5 fu4-rules.check-deprecated-commands.path-command */
const PATH_COMMAND = "add-path";

/** @hime5 fu4-rules.check-deprecated-commands.start */
const START = 0;

/** @hime5 fu4-rules.check-deprecated-commands.one */
const ONE = 1;

/** @hime5 fu4-rules.check-deprecated-commands.empty */
const EMPTY = 0;

/** @hime5 fu4-rules.check-deprecated-commands.name-key */
const NAME_KEY = "name=";

/** @hime5 fu4-rules.check-deprecated-commands.alternatives */
const ALTERNATIVES: Readonly<Record<string, string>> = {
  "set-output": 'echo "{name}={value}" >> $GITHUB_OUTPUT',
  "save-state": 'echo "{name}={value}" >> $GITHUB_STATE',
  "set-env": 'echo "{name}={value}" >> $GITHUB_ENV',
};

/** @hime5 fu4-rules.check-deprecated-commands.path-alternative */
const PATH_ALTERNATIVE = 'echo "{path}" >> $GITHUB_PATH';

/** @hime5 fu4-rules.check-deprecated-commands.space */
const SPACE: ReadonlySet<string> = new Set(["\t", "\n", "\f", "\r", " "]);

/** @hime5 fu4-rules.check-deprecated-commands.name-punctuation */
const NAME_PUNCTUATION: ReadonlySet<string> = new Set(["_", "-"]);

const isLetter = (char: string): boolean =>
  (char >= "a" && char <= "z") || (char >= "A" && char <= "Z");

const isNameChar = (char: string): boolean => isLetter(char) || NAME_PUNCTUATION.has(char);

const isBare = (char: string): boolean => !SPACE.has(char);

const lengthWhile =
  (keep: (char: string) => boolean) =>
  (text: string): number =>
    pipe(Str.split("")(text), Arr.filter(Str.isNonEmpty), Arr.takeWhile(keep), Arr.length);

const dataLength = (rest: string): number => lengthWhile(isBare)(rest);

/** @hime5 fu4-rules.check-deprecated-commands.matched */
interface Matched {
  readonly command: string;
  readonly consumed: number;
}

const pathMatch = (rest: string): Option.Option<Matched> => {
  const prefix = `${PATH_COMMAND}${DELIMITER}`;
  return pipe(
    Option.liftPredicate(rest, Str.startsWith(prefix)),
    Option.map(Str.slice(prefix.length)),
    Option.filter((data) => dataLength(data) > EMPTY),
    Option.map((data) => ({ command: PATH_COMMAND, consumed: prefix.length + dataLength(data) })),
  );
};

const namedMatch =
  (command: string) =>
  (rest: string): Option.Option<Matched> => {
    const afterCommand = Str.slice(command.length)(rest);
    const spaces = lengthWhile((char) => SPACE.has(char))(afterCommand);
    const key = Str.slice(spaces)(afterCommand);
    const afterKey = Str.slice(NAME_KEY.length)(key);
    const nameLength = ONE + lengthWhile(isNameChar)(Str.slice(ONE)(afterKey));
    const data = Str.slice(nameLength + DELIMITER.length)(afterKey);
    const spent = command.length + spaces + NAME_KEY.length + nameLength + DELIMITER.length;
    return pipe(
      Option.liftPredicate(rest, Str.startsWith(command)),
      Option.filter(() => spaces > EMPTY && Str.startsWith(NAME_KEY)(key)),
      Option.filter(() => isLetter(Str.charAt(START)(afterKey).pipe(Option.getOrElse(() => "")))),
      Option.filter(() => Str.startsWith(DELIMITER)(Str.slice(nameLength)(afterKey))),
      Option.filter(() => dataLength(data) > EMPTY),
      Option.map(() => ({ command, consumed: spent + dataLength(data) })),
    );
  };

/** @hime5 fu4-rules.check-deprecated-commands.attempts */
const attempts: readonly ((rest: string) => Option.Option<Matched>)[] = [
  pathMatch,
  ...pipe(
    NAMED_COMMANDS,
    Arr.map((command) => namedMatch(command)),
  ),
];

const matchAfterDelimiter = (rest: string): Option.Option<Matched> =>
  pipe(
    attempts,
    Arr.findFirst((attempt) => Option.isSome(attempt(rest))),
    Option.flatMap((attempt) => attempt(rest)),
  );

/** @hime5 fu4-rules.check-deprecated-commands.found */
export interface Found {
  readonly command: string;
  readonly offset: number;
}

const laterBy =
  (count: number) =>
  (found: readonly Found[]): readonly Found[] =>
    pipe(
      found,
      Arr.map(({ command, offset }) => ({ command, offset: offset + count })),
    );

export const commandsIn = (text: string): readonly Found[] =>
  pipe(
    Str.indexOf(DELIMITER)(text),
    Option.match({
      onNone: () => [],
      onSome: (at) => {
        const from = at + DELIMITER.length;
        const rest = Str.slice(from)(text);
        return pipe(
          matchAfterDelimiter(rest),
          Option.match({
            onNone: () => laterBy(at + ONE)(commandsIn(Str.slice(at + ONE)(text))),
            onSome: ({ command, consumed }) => [
              { command, offset: at },
              ...laterBy(from + consumed)(commandsIn(Str.slice(consumed)(rest))),
            ],
          }),
        );
      },
    }),
  );

export const scriptOf = (step: Step): readonly Text[] =>
  pipe(
    runOf(step),
    Option.flatMap((run) => Option.fromNullishOr(run.run)),
    Option.toArray,
  );

/** @hime5 fu4-rules.check-deprecated-commands.rule */
export const deprecatedCommands: Rule = stepRule({
  description: "Reports workflow commands GitHub removed, such as set-output",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-deprecated-workflow-commands",
  visitor: (fail, { source }): Visitor => ({
    ...noop(),
    step: (step): void => {
      for (const script of scriptOf(step)) {
        for (const { command, offset } of commandsIn(script.value)) {
          const alternative = Option.getOrElse(
            Rec.get(ALTERNATIVES, command),
            () => PATH_ALTERNATIVE,
          );
          fail(
            { ...positionIn(source)(script, offset), within: script },
            `workflow command ${quote(command)} was deprecated. use \`${alternative}\` instead: https://docs.github.com/en/actions/using-workflows/workflow-commands-for-github-actions`,
          );
        }
      }
    },
  }),
});

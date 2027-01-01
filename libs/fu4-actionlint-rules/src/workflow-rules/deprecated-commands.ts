import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Step } from "@r_masseater/fu4-workflow-model/model";
import { positionIn } from "@r_masseater/fu4-workflow-model/places";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { noop, runOf, stepRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

/** @hime5 fu4-actionlint-rules.workflow-rules.delimiter */
const DELIMITER = "::";

/** @hime5 fu4-actionlint-rules.workflow-rules.named-commands */
const NAMED_COMMANDS: readonly string[] = ["save-state", "set-output", "set-env"];

/** @hime5 fu4-actionlint-rules.workflow-rules.path-command */
const PATH_COMMAND = "add-path";

/** @hime5 fu4-actionlint-rules.workflow-rules.start */
const START = 0;

/** @hime5 fu4-actionlint-rules.workflow-rules.one */
const ONE = 1;

/** @hime5 fu4-actionlint-rules.workflow-rules.empty */
const EMPTY = 0;

/** @hime5 fu4-actionlint-rules.workflow-rules.name-key */
const NAME_KEY = "name=";

/** @hime5 fu4-actionlint-rules.workflow-rules.alternatives */
const ALTERNATIVES: Readonly<Record<string, string>> = {
  "set-output": 'echo "{name}={value}" >> $GITHUB_OUTPUT',
  "save-state": 'echo "{name}={value}" >> $GITHUB_STATE',
  "set-env": 'echo "{name}={value}" >> $GITHUB_ENV',
};

/** @hime5 fu4-actionlint-rules.workflow-rules.path-alternative */
const PATH_ALTERNATIVE = 'echo "{path}" >> $GITHUB_PATH';

/** @hime5 fu4-actionlint-rules.workflow-rules.space */
const SPACE: ReadonlySet<string> = new Set(["\t", "\n", "\f", "\r", " "]);

/** @hime5 fu4-actionlint-rules.workflow-rules.name-punctuation */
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

/** @hime5 fu4-actionlint-rules.workflow-rules.matched */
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

/** @hime5 fu4-actionlint-rules.workflow-rules.attempts */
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

/** @hime5 fu4-actionlint-rules.workflow-rules.found */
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

/** @hime5 fu4-actionlint-rules.workflow-rules.rule */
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

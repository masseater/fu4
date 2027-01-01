import { SHELL } from "@r_masseater/fu4-rule-kit/commands";
import { SCRIPT_LANGUAGE } from "@r_masseater/fu4-rule-kit/engine";
import type { ScriptLanguage, Source, SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { descendants, fieldOf, fieldsOf, isType } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, pipe, Record as Rec } from "effect";

import { extractAllFenced } from "#/expressions/index.ts";
import type { StepView } from "#/views/index.ts";

import { normalizeShell } from "./shell.ts";

/** @hime5 fu4-zizmor-audits.scripts.script-parser */
export type ScriptParser = (language: ScriptLanguage, text: string) => Source;

export type Dialect = (typeof SHELL)["bash" | "pwsh" | "cmd"];

export type ScriptDialect = Exclude<Dialect, "cmd">;

/** @hime5 fu4-zizmor-audits.scripts.command */
export interface Command {
  readonly name: string;
  readonly args: readonly string[];
  readonly start: number;
  readonly text: string;
}

/** @hime5 fu4-zizmor-audits.scripts.original */
export type Original = (node: SyntaxNode) => string;

/** @hime5 fu4-zizmor-audits.scripts.dialects */
const DIALECTS: ReadonlyMap<string, Dialect> = new Map<string, Dialect>(
  Rec.toEntries<string, Dialect>({
    bash: SHELL.bash,
    sh: SHELL.bash,
    zsh: SHELL.bash,
    cmd: SHELL.cmd,
    pwsh: SHELL.pwsh,
    powershell: SHELL.pwsh,
  }),
);

const LANGUAGES = { bash: SCRIPT_LANGUAGE.bash, pwsh: SCRIPT_LANGUAGE.powershell } as const;

/** @hime5 fu4-zizmor-audits.scripts.pwsh-node-by-name */
export const PWSH_NODE = {
  commandArgument: "command_argument",
  commandParameter: "command_parameter",
  redirection: "redirection",
  comment: "comment",
  lineContinuation: "line_continuation",
  verbatimArguments: "verbatim_arguments",
} as const;

const PWSH_ELEMENTS = Rec.values(PWSH_NODE);

export const shellOf = (step: StepView): string =>
  Option.match(step.shell(), { onNone: (): string => SHELL.bash, onSome: ([shell]) => shell });

export const dialectOf = (step: StepView): Option.Option<Dialect> =>
  pipe(shellOf(step), normalizeShell, (shell) => Option.fromNullishOr(DIALECTS.get(shell)));

export const scriptDialectOf = (step: StepView): Option.Option<ScriptDialect> =>
  Option.filter(dialectOf(step), (dialect): dialect is ScriptDialect => dialect !== SHELL.cmd);

export const treeOf =
  (parse: ScriptParser) =>
  (dialect: ScriptDialect, text: string): Option.Option<SyntaxNode> =>
    Option.fromNullishOr(parse(LANGUAGES[dialect], text).syntax);

/** @hime5 fu4-zizmor-audits.scripts.mask */
const MASK = "x";

/** @hime5 fu4-zizmor-audits.scripts.start */
const START = 0;

const masked = (text: string): string =>
  Arr.reduce(
    extractAllFenced(text),
    text,
    (current, { start, end }) =>
      `${Str.slice(START, start)(current)}${Str.repeat(end - start)(MASK)}${Str.slice(end)(current)}`,
  );

export const originalOf =
  (text: string): Original =>
  (node) =>
    Str.slice(node.start, node.end)(text);

export const maskedTreeOf =
  (parse: ScriptParser) =>
  (dialect: ScriptDialect, text: string): Option.Option<SyntaxNode> =>
    treeOf(parse)(dialect, masked(text));

const bashCommand =
  (original: Original) =>
  (node: SyntaxNode): Option.Option<Command> => {
    const args = pipe(
      fieldsOf("argument")(node),
      Arr.filter((child) => child.named),
    );
    if (!Arr.isReadonlyArrayNonEmpty(args)) {
      return Option.none();
    }
    return Option.map(fieldOf("name")(node), (name) => ({
      name: original(name),
      args: pipe(args, Arr.map(original)),
      start: node.start,
      text: original(node),
    }));
  };

export const ofType = (
  ...types: readonly string[]
): ((node: Option.Option<SyntaxNode>) => Option.Option<SyntaxNode>) =>
  Option.filter(isType(...types));

const pwshName = (name: SyntaxNode): Option.Option<SyntaxNode> => {
  if (name.type === "invocation_operator_command") {
    return ofType(PWSH_NODE.commandArgument)(fieldOf("command")(name));
  }
  return Option.liftPredicate(name, isType("command_name"));
};

const pwshCommand =
  (original: Original) =>
  (node: SyntaxNode): Option.Option<Command> => {
    const elements = pipe(
      node.children,
      Arr.filter((child) => child.field !== "name" && isType(...PWSH_ELEMENTS)(child)),
    );
    if (!Arr.isReadonlyArrayNonEmpty(elements)) {
      return Option.none();
    }
    return pipe(
      fieldOf("name")(node),
      Option.flatMap(pwshName),
      Option.map((name) => ({
        name: original(name),
        args: pipe(
          elements,
          Arr.filter(isType(PWSH_NODE.commandArgument, PWSH_NODE.commandParameter)),
          Arr.map(original),
        ),
        start: node.start,
        text: original(node),
      })),
    );
  };

/** @hime5 fu4-zizmor-audits.scripts.command-readers */
const COMMANDS = { bash: bashCommand, pwsh: pwshCommand } as const;

const commandsOf =
  (dialect: ScriptDialect, run: string) =>
  (root: SyntaxNode): readonly Command[] =>
    pipe(
      descendants(root),
      Arr.filter(isType("command")),
      Arr.flatMap((node) => Option.toArray(COMMANDS[dialect](originalOf(run))(node))),
    );

export const matchingCommands =
  (matches: (command: Command) => boolean) =>
  (parse: ScriptParser) =>
  (dialect: ScriptDialect, run: string): readonly Command[] =>
    pipe(
      Option.toArray(maskedTreeOf(parse)(dialect, run)),
      Arr.flatMap(commandsOf(dialect, run)),
      Arr.filter(matches),
    );

export const stepCommands =
  (find: ReturnType<typeof matchingCommands>) =>
  (parse: ScriptParser) =>
  (step: StepView): readonly Command[] => {
    const { body } = step;
    if (body.type !== "run") {
      return [];
    }
    return pipe(
      Option.toArray(scriptDialectOf(step)),
      Arr.flatMap((dialect) => find(parse)(dialect, body.run)),
    );
  };

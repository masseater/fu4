import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { SyntaxNode } from "#/fu4.ts";
import { fieldOf, fieldsOf, isType } from "#/syntax/index.ts";

import { literalOf } from "./command-name.ts";
import { report } from "./finding.ts";
import type { State } from "./finding.ts";
import { firstNamed } from "./node.ts";

/** @hime5 fu4-rules.shell-commands.single */
const SINGLE = 1;

/** @hime5 fu4-rules.shell-commands.quotes */
const QUOTES = 2;

/** @hime5 fu4-rules.shell-commands.comparisons */
const COMPARISONS = new Set(["test", "expr"]);

/** @hime5 fu4-rules.shell-commands.assigned */
const ASSIGNED = /^=(?!=)/u;

/** @hime5 fu4-rules.shell-commands.unquoted-words */
const UNQUOTED = new Set(["word", "concatenation"]);

/** @hime5 fu4-rules.shell-commands.command */
interface Command {
  readonly node: SyntaxNode;
  readonly name: Option.Option<SyntaxNode>;
  readonly arguments: readonly SyntaxNode[];
}

const nameText = (command: Command): string =>
  pipe(
    command.name,
    Option.map((name) => name.text),
    Option.getOrElse(() => ""),
  );

const onlyOf = (nodes: readonly SyntaxNode[]): Option.Option<SyntaxNode> =>
  Option.filter(Arr.head(nodes), () => nodes.length === SINGLE);

const isTrailingDot = (name: string): boolean => name.length > SINGLE && Str.endsWith(".")(name);

const checkTrailingDot = (state: State, command: Command): void => {
  const dotted = pipe(
    command.name,
    Option.filter((node) => Option.exists(firstNamed(node), (word) => word.type === "word")),
    Option.filter((node) => Option.exists(literalOf(node), isTrailingDot)),
  );
  for (const node of Option.toArray(dotted)) {
    report({ state, code: "trailingDot" })(node);
  }
};

const checkSpacedAssignment = (state: State, command: Command): void => {
  const first = pipe(
    Arr.head(command.arguments),
    Option.filter((node) => UNQUOTED.has(node.type) && ASSIGNED.test(node.text)),
    Option.filter(() => Option.isSome(command.name) && !COMPARISONS.has(nameText(command))),
  );
  for (const node of Option.toArray(first)) {
    report({ state, code: "spacedAssignment" })(node);
  }
};

const isQuotedSubstitution = (node: SyntaxNode): boolean =>
  node.type === "string" &&
  node.namedChildren.length === SINGLE &&
  Option.exists(
    firstNamed(node),
    (child) =>
      child.type === "command_substitution" && node.text.length === child.text.length + QUOTES,
  );

const substitutionIn = (node: SyntaxNode): Option.Option<SyntaxNode> => {
  if (isQuotedSubstitution(node)) {
    return firstNamed(node);
  }
  return Option.liftPredicate(node, isType("command_substitution"));
};

const checkUselessEcho = (state: State, command: Command): void => {
  const only = pipe(
    onlyOf(command.arguments),
    Option.filter(() => nameText(command) === "echo"),
    Option.filter((node) =>
      Option.exists(substitutionIn(node), ({ namedChildren }) =>
        Option.exists(
          onlyOf(namedChildren),
          ({ type }) => type !== "file_redirect" && type !== "comment",
        ),
      ),
    ),
  );
  for (const node of Option.toArray(only)) {
    report({ state, code: "uselessEcho" })(node);
  }
};

export const checkCommand =
  (state: State) =>
  (node: SyntaxNode): void => {
    const command: Command = {
      node,
      name: fieldOf("name")(node),
      arguments: fieldsOf("argument")(node),
    };
    checkTrailingDot(state, command);
    checkSpacedAssignment(state, command);
    checkUselessEcho(state, command);
  };

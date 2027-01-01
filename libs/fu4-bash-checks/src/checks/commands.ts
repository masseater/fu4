import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf, fieldsOf, isType } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { BASH_NODE, firstNamed, literalOf } from "#/nodes/index.ts";

import { report } from "./state.ts";
import type { State } from "./state.ts";

/** @hime5 fu4-bash-checks.checks.single */
const SINGLE = 1;

/** @hime5 fu4-bash-checks.checks.quotes */
const QUOTES = 2;

/** @hime5 fu4-bash-checks.checks.comparisons */
const COMPARISONS = new Set(["test", "expr"]);

/** @hime5 fu4-bash-checks.checks.assigned */
const ASSIGNED = /^=(?!=)/u;

/** @hime5 fu4-bash-checks.checks.unquoted-words */
const UNQUOTED = new Set<string>([BASH_NODE.word, BASH_NODE.concatenation]);

/** @hime5 fu4-bash-checks.checks.command */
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
    Option.filter((node) =>
      Option.exists(firstNamed(node), (word) => word.type === BASH_NODE.word),
    ),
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
  node.type === BASH_NODE.string &&
  node.namedChildren.length === SINGLE &&
  Option.exists(
    firstNamed(node),
    (child) =>
      child.type === BASH_NODE.commandSubstitution &&
      node.text.length === child.text.length + QUOTES,
  );

const substitutionIn = (node: SyntaxNode): Option.Option<SyntaxNode> => {
  if (isQuotedSubstitution(node)) {
    return firstNamed(node);
  }
  return Option.liftPredicate(node, isType(BASH_NODE.commandSubstitution));
};

const checkUselessEcho = (state: State, command: Command): void => {
  const only = pipe(
    onlyOf(command.arguments),
    Option.filter(() => nameText(command) === "echo"),
    Option.filter((node) =>
      Option.exists(substitutionIn(node), ({ namedChildren }) =>
        Option.exists(
          onlyOf(namedChildren),
          ({ type }) => type !== BASH_NODE.fileRedirect && type !== BASH_NODE.comment,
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

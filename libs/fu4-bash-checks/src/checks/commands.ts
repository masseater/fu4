import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { soleOf } from "@r_masseater/fu4-rule-kit/sole";
import { fieldOf, fieldsOf, isType } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { CodeName } from "#/codes/index.ts";
import { BASH_NODE, firstNamed, literalOf, statementsOf } from "#/nodes/index.ts";

import { report } from "./state.ts";
import type { State } from "./state.ts";

/** @hime5 fu4-bash-checks.checks.dot-alone */
const DOT_ALONE = 1;

/** @hime5 fu4-bash-checks.checks.only-child */
const ONLY_CHILD = 1;

/** @hime5 fu4-bash-checks.checks.quotes */
const QUOTES = 2;

/** @hime5 fu4-bash-checks.checks.comparisons */
const COMPARISONS = new Set(["test", "expr"]);

/** @hime5 fu4-bash-checks.checks.assigned */
const ASSIGNED = /^=(?!=)/u;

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

const isTrailingDot = (name: string): boolean => name.length > DOT_ALONE && Str.endsWith(".")(name);

const trailingDot = (command: Command): Option.Option<SyntaxNode> =>
  pipe(
    command.name,
    Option.filter((node) =>
      Option.exists(firstNamed(node), (word) => word.type === BASH_NODE.word),
    ),
    Option.filter((node) => Option.exists(literalOf(node), isTrailingDot)),
  );

const spacedAssignment = (command: Command): Option.Option<SyntaxNode> =>
  pipe(
    Arr.head(command.arguments),
    Option.filter((node) => UNQUOTED.has(node.type) && ASSIGNED.test(node.text)),
    Option.filter(() => Option.isSome(command.name) && !COMPARISONS.has(nameText(command))),
  );

const isQuotedSubstitution = (node: SyntaxNode): boolean =>
  node.type === BASH_NODE.string &&
  node.namedChildren.length === ONLY_CHILD &&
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

const uselessEcho = (command: Command): Option.Option<SyntaxNode> =>
  pipe(
    soleOf(command.arguments),
    Option.filter(() => nameText(command) === "echo"),
    Option.filter((node) =>
      Option.exists(substitutionIn(node), ({ children }) =>
        Option.exists(
          soleOf(statementsOf(children)),
          ({ type }) => type !== BASH_NODE.fileRedirect,
        ),
      ),
    ),
  );

/** @hime5 fu4-bash-checks.checks.command-checks */
const CHECKS: readonly (readonly [CodeName, (command: Command) => Option.Option<SyntaxNode>])[] = [
  ["trailingDot", trailingDot],
  ["spacedAssignment", spacedAssignment],
  ["uselessEcho", uselessEcho],
];

export const checkCommand =
  (state: State) =>
  (node: SyntaxNode): void => {
    const command: Command = {
      node,
      name: fieldOf("name")(node),
      arguments: fieldsOf("argument")(node),
    };
    for (const [code, check] of CHECKS) {
      for (const found of Option.toArray(check(command))) {
        report({ state, code })(found);
      }
    }
  };

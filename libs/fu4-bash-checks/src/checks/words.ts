import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { soleOf } from "@r_masseater/fu4-rule-kit/sole";
import { fieldTextOf, isType, parentOf } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { CodeName } from "#/codes/index.ts";
import {
  BASH_NODE,
  ancestors,
  commandNameOf,
  effectiveWordOf,
  sameNode,
  statementsOf,
} from "#/nodes/index.ts";

import { contextOf } from "./context.ts";
import type { Context } from "./context.ts";
import { report } from "./state.ts";
import type { State } from "./state.ts";

/** @hime5 fu4-bash-checks.checks.numeric-parameters */
const NUMERIC = new Set(["$#", "$?", "$$", "$!", "$-"]);

const isNumeric = (expansion: string): boolean =>
  NUMERIC.has(expansion) || Str.startsWith("${#")(expansion);

/** @hime5 fu4-bash-checks.checks.unquoted-array */
const UNQUOTED_ARRAY = /^\$(?:@$|\{(?:!?\w+\[@\]|@)(?!:?\+))/u;

/** @hime5 fu4-bash-checks.checks.arithmetic-variable */
const ARITHMETIC_VARIABLE = /^\$(?:[A-Za-z_]\w*|\{[A-Za-z_]\w*(?:\[[^\]/.:#%?*@$!+=^,-]*\])?\})$/u;

/** @hime5 fu4-bash-checks.checks.assigning */
const ASSIGNING = /^\$\{\w+(?:\[[^\]]*\])?:?=/u;

/** @hime5 fu4-bash-checks.checks.keyed-element */
const KEYED = /^\[[^\]]*\]\+?=/u;

/** @hime5 fu4-bash-checks.checks.quoted-alternative */
const QUOTED_ALTERNATIVE = /^\$\{[^:+]*(?:\[[^\]]*\])?:?\+/u;

/** @hime5 fu4-bash-checks.checks.assignment-like */
const ASSIGNMENT_LIKE = /^\$\{?\w+\}?=/u;

/** @hime5 fu4-bash-checks.checks.escaped-quote */
const ESCAPED_QUOTE = String.raw`\"`;

/** @hime5 fu4-bash-checks.checks.split-commands */
const SPLIT_COMMANDS = new Set(["seq", "pgrep"]);

/** @hime5 fu4-bash-checks.checks.whole-string */
const WHOLE_STRING = 1;

/** @hime5 fu4-bash-checks.checks.neighbor */
const NEIGHBOR = 1;

const wordOf = (node: SyntaxNode): SyntaxNode =>
  pipe(
    parentOf(node),
    Option.filter(
      (parent) => parent.type === BASH_NODE.string && parent.namedChildren.length === WHOLE_STRING,
    ),
    Option.getOrElse(() => node),
  );

const usedAsCommandName = (node: SyntaxNode): boolean => {
  const word = wordOf(node);
  const command = pipe(
    parentOf(word),
    Option.flatMap((parent) => {
      if (parent.type === BASH_NODE.commandName) {
        return parentOf(parent);
      }
      return Option.some(parent);
    }),
    Option.filter((parent) => parent.type === BASH_NODE.command),
  );
  return pipe(
    command,
    Option.flatMap(effectiveWordOf),
    Option.exists((effective) => effective.id === word.id || effective.id === node.id),
  );
};

const isAssignmentLike = (node: SyntaxNode): boolean =>
  pipe(
    parentOf(node),
    Option.filter(
      (parent) =>
        parent.type === BASH_NODE.concatenation &&
        Option.exists(Arr.head(parent.namedChildren), sameNode(node)) &&
        ASSIGNMENT_LIKE.test(parent.text),
    ),
    Option.flatMap(parentOf),
    Option.exists((parent) => parent.type === BASH_NODE.commandName),
  );

const isInQuotedBackticks = (node: SyntaxNode): boolean =>
  pipe(
    ancestors(node),
    Arr.some(
      (parent) =>
        parent.type === BASH_NODE.commandSubstitution &&
        Str.startsWith("`")(parent.text) &&
        Option.exists(parentOf(parent), (outer) => outer.type === BASH_NODE.string),
    ),
  );

const isEscapedQuoted = (node: SyntaxNode): boolean =>
  pipe(
    parentOf(node),
    Option.filter((parent) => parent.type === BASH_NODE.concatenation),
    Option.exists((parent) => {
      const siblings = parent.namedChildren;
      const index = Arr.findFirstIndex(siblings, sameNode(node));
      return Option.exists(index, (found) => {
        const before = Arr.get(siblings, found - NEIGHBOR);
        const after = Arr.get(siblings, found + NEIGHBOR);
        return (
          Option.exists(before, (sibling) => Str.endsWith(ESCAPED_QUOTE)(sibling.text)) &&
          Option.exists(after, (sibling) => Str.startsWith(ESCAPED_QUOTE)(sibling.text))
        );
      });
    }),
  ) && isInQuotedBackticks(node);

const isCommandName = (node: SyntaxNode): boolean =>
  usedAsCommandName(node) || isAssignmentLike(node) || isEscapedQuoted(node);

const shouldBeSplit = (node: SyntaxNode): boolean =>
  pipe(
    soleOf(statementsOf(node.children)),
    Option.filter((child) => child.type === BASH_NODE.command),
    Option.flatMap(commandNameOf),
    Option.exists((name) => SPLIT_COMMANDS.has(name)),
  );

const isAssigningDefault = (node: SyntaxNode): boolean =>
  ASSIGNING.test(node.text) &&
  pipe(
    ancestors(node),
    Arr.findFirst(isType(BASH_NODE.command)),
    Option.flatMap(commandNameOf),
    Option.contains(":"),
  );

const isQuiet = (state: State, node: SyntaxNode): boolean =>
  isAssigningDefault(node) ||
  state.cleanReads.has(node.id) ||
  isCommandName(node) ||
  QUOTED_ALTERNATIVE.test(node.text);

const wordCode = (
  state: State,
  node: SyntaxNode,
): Option.Option<Extract<ExpansionCode, "unquotedArray" | "unquotedExpansion">> => {
  if (UNQUOTED_ARRAY.test(node.text)) {
    return Option.some("unquotedArray");
  }
  return pipe(
    Option.some("unquotedExpansion" as const),
    Option.filter(() => !isNumeric(node.text) && !isQuiet(state, node)),
  );
};

type ExpansionCode = Extract<
  CodeName,
  "arithmeticDollar" | "unquotedArray" | "unquotedArrayElement" | "unquotedExpansion"
>;

const arrayCode = (node: SyntaxNode): Option.Option<ExpansionCode> => {
  const keyed = Option.exists(parentOf(node), ({ text }) => KEYED.test(text));
  return Option.liftPredicate(
    "unquotedArrayElement" as const,
    () => !keyed && !isNumeric(node.text) && !QUOTED_ALTERNATIVE.test(node.text),
  );
};

const listCode = (node: SyntaxNode): Option.Option<ExpansionCode> =>
  Option.liftPredicate("unquotedArray" as const, () => UNQUOTED_ARRAY.test(node.text));

const arithmeticCode = (node: SyntaxNode): Option.Option<ExpansionCode> => {
  const based = Option.exists(parentOf(node), isType(BASH_NODE.number));
  return Option.liftPredicate(
    "arithmeticDollar" as const,
    () => !based && ARITHMETIC_VARIABLE.test(node.text),
  );
};

const isAssociativeIndex = (state: State, node: SyntaxNode): boolean =>
  pipe(
    ancestors(node),
    Arr.findFirst(isType(BASH_NODE.subscript)),
    Option.flatMap(fieldTextOf("name")),
    Option.exists((name) => state.associative.has(name)),
  );

/** @hime5 fu4-bash-checks.checks.expansion-code-reader */
type ReadCode = (state: State, node: SyntaxNode) => Option.Option<ExpansionCode>;

/** @hime5 fu4-bash-checks.checks.expansion-codes */
const EXPANSION_CODES: Readonly<Record<Context, ReadCode>> = {
  word: wordCode,
  array: (_state, node) => arrayCode(node),
  list: (_state, node) => listCode(node),
  arithmetic: (_state, node) => arithmeticCode(node),
  index: (state, node) =>
    Option.filter(arithmeticCode(node), () => !isAssociativeIndex(state, node)),
  quiet: Option.none,
};

export const checkExpansion =
  (state: State) =>
  (node: SyntaxNode): void => {
    for (const code of Option.toArray(EXPANSION_CODES[contextOf(node)](state, node))) {
      report({ state, code })(node);
    }
  };

export const checkSubstitution =
  (state: State) =>
  (node: SyntaxNode): void => {
    if (contextOf(node) === "word" && !usedAsCommandName(node) && !shouldBeSplit(node)) {
      report({ state, code: "unquotedSubstitution" })(node);
    }
    if (Str.startsWith("`")(node.text)) {
      report({ state, code: "backticks" })(node);
    }
  };

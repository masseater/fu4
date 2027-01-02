import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { isType, parentOf } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import {
  BASH_NODE,
  ancestors,
  commandNameOf,
  contains,
  isArithmeticCommand,
} from "#/nodes/index.ts";

/** @hime5 fu4-bash-checks.checks.context */
export type Context = "arithmetic" | "array" | "index" | "list" | "quiet" | "word";

/** @hime5 fu4-bash-checks.checks.node-contexts */
const CONTEXTS: Readonly<Record<string, Context>> = {
  [BASH_NODE.string]: "quiet",
  [BASH_NODE.heredocBody]: "quiet",
  [BASH_NODE.variableAssignments]: "quiet",
  [BASH_NODE.caseStatement]: "quiet",
  [BASH_NODE.forStatement]: "list",
  [BASH_NODE.cStyleForStatement]: "arithmetic",
  [BASH_NODE.unsetCommand]: "word",
  [BASH_NODE.expansion]: "quiet",
  [BASH_NODE.arithmeticExpansion]: "arithmetic",
  [BASH_NODE.array]: "array",
  [BASH_NODE.fileRedirect]: "word",
  [BASH_NODE.herestringRedirect]: "word",
};

/** @hime5 fu4-bash-checks.checks.following-word */
const FOLLOWING_WORD = 1;

const testContext = (node: SyntaxNode): Context => {
  if (Str.startsWith("[[")(node.text)) {
    return "quiet";
  }
  return "word";
};

const assignmentContext = (node: SyntaxNode): Context => {
  if (Option.exists(parentOf(node), isType(BASH_NODE.cStyleForStatement))) {
    return "arithmetic";
  }
  return "quiet";
};

const subscriptContext = (node: SyntaxNode): Context => {
  if (Option.exists(parentOf(node), isType(BASH_NODE.expansion))) {
    return "quiet";
  }
  return "index";
};

const commandContext = (node: SyntaxNode): Context => {
  if (Option.contains(commandNameOf(node), "let")) {
    return "quiet";
  }
  return "word";
};

/** @hime5 fu4-bash-checks.checks.varying-contexts */
const VARYING: Readonly<Record<string, (node: SyntaxNode) => Context>> = {
  [BASH_NODE.testCommand]: testContext,
  [BASH_NODE.variableAssignment]: assignmentContext,
  [BASH_NODE.subscript]: subscriptContext,
  [BASH_NODE.command]: commandContext,
};

const splitFromAssignment = (declaration: SyntaxNode, node: SyntaxNode): boolean =>
  pipe(
    Arr.zip(declaration.children, Arr.drop(declaration.children, FOLLOWING_WORD)),
    Arr.some(([before, word]) => contains(node)(word) && before.end === word.start),
  );

const declarationContext = (declaration: SyntaxNode, node: SyntaxNode): Context => {
  if (splitFromAssignment(declaration, node)) {
    return "quiet";
  }
  return "word";
};

const contextAt =
  (origin: SyntaxNode) =>
  (node: SyntaxNode): Option.Option<Context> => {
    if (node.type === BASH_NODE.declarationCommand) {
      return Option.some(declarationContext(node, origin));
    }
    if (isArithmeticCommand(node)) {
      return Option.some("arithmetic");
    }
    return pipe(
      Rec.get(VARYING, node.type),
      Option.map((read) => read(node)),
      Option.orElse(() => Rec.get(CONTEXTS, node.type)),
    );
  };

export const contextOf = (node: SyntaxNode): Context =>
  pipe(
    ancestors(node),
    Arr.findFirst(contextAt(node)),
    Option.getOrElse((): Context => "quiet"),
  );

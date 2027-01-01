import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { isType } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import {
  ancestors,
  commandNameOf,
  contains,
  isArithmeticCommand,
  parentOf,
} from "#/nodes/index.ts";

/** @hime5 fu4-bash-checks.checks.context */
export type Context = "arithmetic" | "array" | "index" | "list" | "quiet" | "word";

/** @hime5 fu4-bash-checks.checks.node-contexts */
const CONTEXTS: Readonly<Record<string, Context>> = {
  string: "quiet",
  heredoc_body: "quiet",
  variable_assignments: "quiet",
  case_statement: "quiet",
  for_statement: "list",
  c_style_for_statement: "arithmetic",
  unset_command: "word",
  expansion: "quiet",
  arithmetic_expansion: "arithmetic",
  array: "array",
  file_redirect: "word",
  herestring_redirect: "word",
};

/** @hime5 fu4-bash-checks.checks.one */
const ONE = 1;

const testContext = (node: SyntaxNode): Context => {
  if (Str.startsWith("[[")(node.text)) {
    return "quiet";
  }
  return "word";
};

const assignmentContext = (node: SyntaxNode): Context => {
  if (Option.exists(parentOf(node), isType("c_style_for_statement"))) {
    return "arithmetic";
  }
  return "quiet";
};

const subscriptContext = (node: SyntaxNode): Context => {
  if (Option.exists(parentOf(node), isType("variable_assignment"))) {
    return "index";
  }
  return "quiet";
};

const commandContext = (node: SyntaxNode): Context => {
  if (Option.contains(commandNameOf(node), "let")) {
    return "quiet";
  }
  return "word";
};

/** @hime5 fu4-bash-checks.checks.varying-contexts */
const VARYING: Readonly<Record<string, (node: SyntaxNode) => Context>> = {
  test_command: testContext,
  variable_assignment: assignmentContext,
  subscript: subscriptContext,
  command: commandContext,
};

const splitFromAssignment = (declaration: SyntaxNode, node: SyntaxNode): boolean =>
  pipe(
    Arr.zip(declaration.children, Arr.drop(declaration.children, ONE)),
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
    if (node.type === "declaration_command") {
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

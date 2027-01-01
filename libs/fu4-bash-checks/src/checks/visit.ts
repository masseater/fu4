import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Option, Record as Rec } from "effect";

import { BASH_NODE } from "#/nodes/index.ts";

import { checkCommand } from "./commands.ts";
import { checkSingleQuoted } from "./quotes.ts";
import { checkPipeline, checkRedirect, checkSequence } from "./sequences.ts";
import type { State } from "./state.ts";
import { checkUses } from "./uses.ts";
import {
  checkArithmeticWrites,
  checkAssignment,
  checkCommandWrites,
  checkDeclaration,
  checkLoopVariable,
  checkMaskedReturns,
  checkName,
  checkTestUse,
} from "./variables.ts";
import { checkExpansion, checkSubstitution } from "./words.ts";

/** @hime5 fu4-bash-checks.checks.check */
type Check = (state: State) => (node: SyntaxNode) => void;

/** @hime5 fu4-bash-checks.checks.checks */
const CHECKS: Readonly<Record<string, Check>> = {
  [BASH_NODE.simpleExpansion]: checkExpansion,
  [BASH_NODE.expansion]: checkExpansion,
  [BASH_NODE.commandSubstitution]: checkSubstitution,
  [BASH_NODE.command]: (state) => (node) => {
    checkCommand(state)(node);
    checkCommandWrites(state)(node);
  },
  [BASH_NODE.arithmeticExpansion]: checkArithmeticWrites,
  [BASH_NODE.compoundStatement]: checkArithmeticWrites,
  [BASH_NODE.cStyleForStatement]: checkArithmeticWrites,
  [BASH_NODE.forStatement]: checkLoopVariable,
  [BASH_NODE.unaryExpression]: checkTestUse,
  [BASH_NODE.declarationCommand]: (state) => (node) => {
    checkDeclaration(state)(node);
    checkMaskedReturns(state)(node);
  },
  [BASH_NODE.rawString]: checkSingleQuoted,
  [BASH_NODE.pipeline]: checkPipeline,
  [BASH_NODE.redirectedStatement]: checkRedirect,
  [BASH_NODE.variableAssignment]: checkAssignment,
  [BASH_NODE.variableName]: checkName,
};

export const visit =
  (state: State) =>
  (node: SyntaxNode): void => {
    checkSequence(state)(node);
    checkUses(state)(node);
    for (const check of Option.toArray(Rec.get(CHECKS, node.type))) {
      check(state)(node);
    }
    for (const child of node.namedChildren) {
      visit(state)(child);
    }
  };

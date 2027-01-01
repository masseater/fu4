import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Option, Record as Rec } from "effect";

import type { State } from "#/findings/index.ts";
import {
  checkAssignment,
  checkCommandWrites,
  checkDeclaration,
  checkLoopVariable,
  checkMaskedReturns,
  checkName,
  checkTestUse,
} from "#/variables/index.ts";

import { checkCommand } from "./commands.ts";
import { checkSingleQuoted } from "./quotes.ts";
import { checkPipeline, checkRedirect, checkSequence } from "./sequences.ts";
import { checkUses } from "./uses.ts";
import { checkExpansion, checkSubstitution } from "./words.ts";

/** @hime5 fu4-bash-checks.checks.check */
type Check = (state: State) => (node: SyntaxNode) => void;

/** @hime5 fu4-bash-checks.checks.checks */
const CHECKS: Readonly<Record<string, Check>> = {
  simple_expansion: checkExpansion,
  expansion: checkExpansion,
  command_substitution: checkSubstitution,
  command: (state) => (node) => {
    checkCommand(state)(node);
    checkCommandWrites(state)(node);
  },
  for_statement: checkLoopVariable,
  unary_expression: checkTestUse,
  declaration_command: (state) => (node) => {
    checkDeclaration(state)(node);
    checkMaskedReturns(state)(node);
  },
  raw_string: checkSingleQuoted,
  pipeline: checkPipeline,
  redirected_statement: checkRedirect,
  variable_assignment: checkAssignment,
  variable_name: checkName,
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

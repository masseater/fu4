import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, pipe } from "effect";

import { BASH_NODE, arithmeticWrites, isArithmeticCommand } from "#/nodes/index.ts";

import { makeAnalysis } from "./analysis.ts";
import type { Execute } from "./analysis.ts";
import { ASSIGN_HANDLERS } from "./assign.ts";
import { CALL_HANDLERS, callFunction } from "./calls.ts";
import { STATUS, initialScope, setAll, setWrites } from "./scope.ts";
import type { Scope } from "./scope.ts";
import { STATEMENT_HANDLERS } from "./statements.ts";

const sequence: Execute = (analysis, flow, node) => analysis.block(flow, node.namedChildren);

const compound: Execute = (analysis, flow, node) => {
  if (!isArithmeticCommand(node)) {
    return sequence(analysis, flow, node);
  }
  analysis.scan(flow, node);
  return setWrites(arithmeticWrites(node.namedChildren))(flow);
};

const unset: Execute = (analysis, flow, node) => {
  analysis.scan(flow, node);
  return setAll(
    pipe(
      node.namedChildren,
      Arr.filter((child) => child.type === BASH_NODE.variableName),
      Arr.map((child) => ({ name: child.text, status: STATUS.dirty })),
    ),
  )(flow);
};

const isolated: Execute = (analysis, flow, node) => {
  for (const child of node.namedChildren) {
    analysis.exec(flow, child);
  }
  return flow;
};

const subshell: Execute = (analysis, flow, node) => {
  sequence(analysis, flow, node);
  return flow;
};

const scanOnly: Execute = (analysis, flow, node) => {
  analysis.scan(flow, node);
  return flow;
};

/** @hime5 fu4-bash-checks.flow.clean-reads-handlers */
const HANDLERS: ReadonlyMap<string, Execute> = new Map<string, Execute>([
  [BASH_NODE.comment, (_analysis, flow): Option.Option<Scope> => flow],
  [BASH_NODE.program, sequence],
  [BASH_NODE.compoundStatement, compound],
  [BASH_NODE.doGroup, sequence],
  [BASH_NODE.variableAssignments, sequence],
  [BASH_NODE.negatedCommand, sequence],
  [BASH_NODE.unsetCommand, unset],
  [BASH_NODE.pipeline, isolated],
  [BASH_NODE.subshell, subshell],
  ...ASSIGN_HANDLERS,
  ...CALL_HANDLERS,
  ...STATEMENT_HANDLERS,
]);

const execute: Execute = (analysis, flow, node) =>
  pipe(
    Option.fromNullishOr(HANDLERS.get(node.type)),
    Option.getOrElse(() => scanOnly),
  )(analysis, flow, node);

export const cleanReads = (root: SyntaxNode): ReadonlySet<number> => {
  const analysis = makeAnalysis(execute);
  const last = analysis.exec(Option.some(initialScope()), root);
  for (const callee of analysis.uncalled()) {
    callFunction(analysis, last, callee);
  }
  return analysis.cleanReads();
};

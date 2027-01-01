import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf, fieldsOf, namedOfType } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, pipe } from "effect";

import { BASH_NODE, arithmeticWrites, splitAtThen, statementsOf } from "#/nodes/index.ts";

import type { Analysis, Execute, Step } from "./analysis.ts";
import { STATUS, joinAll, mergeAll, scopeOf, setStatus, setWrites } from "./scope.ts";
import type { Scope, Status } from "./scope.ts";
import { valueStatus } from "./values.ts";

/** @hime5 fu4-bash-checks.flow.clauses */
interface Clauses {
  readonly analysis: Analysis;
  readonly node: SyntaxNode;
  readonly tested: Option.Option<Scope>;
}

const clauseOutcomes = ({ analysis, node, tested }: Clauses): readonly Option.Option<Scope>[] => {
  let current = tested;
  const outcomes: Option.Option<Scope>[] = [];
  for (const clause of node.namedChildren) {
    if (clause.type === BASH_NODE.elifClause) {
      const split = splitAtThen(clause);
      current = analysis.block(current, split.condition);
      outcomes.push(analysis.block(current, split.body));
    }
  }
  const otherwise = pipe(
    node.namedChildren,
    Arr.findFirst((clause) => clause.type === BASH_NODE.elseClause),
    Option.match({
      onNone: () => current,
      onSome: (clause) => analysis.block(current, clause.namedChildren),
    }),
  );
  return [...outcomes, otherwise];
};

const branch: Execute = (analysis, flow, node) => {
  const { condition, body } = splitAtThen(node);
  const tested = analysis.block(flow, condition);
  return joinAll([analysis.block(tested, body), ...clauseOutcomes({ analysis, node, tested })]);
};

const bodyOf = (node: SyntaxNode): readonly SyntaxNode[] =>
  pipe(
    fieldOf("body")(node),
    Option.map((body) => body.namedChildren),
    Option.getOrElse((): readonly SyntaxNode[] => []),
  );

const loop: Execute = (analysis, flow, node) => {
  const conditions = fieldsOf("condition")(node);
  const body = bodyOf(node);
  const first = analysis.block(flow, conditions);
  const looped = analysis.block(first, body);
  const second = analysis.block(joinAll([first, looped]), conditions);
  analysis.block(second, body);
  return joinAll([first, second]);
};

const valuesStatus = (flow: Option.Option<Scope>, values: readonly SyntaxNode[]): Status => {
  if (!Arr.isReadonlyArrayNonEmpty(values)) {
    return STATUS.dirty;
  }
  const statusIn = valueStatus(scopeOf(flow));
  return mergeAll(pipe(values, Arr.map(statusIn)));
};

const forIn: Execute = (analysis, flow, node) => {
  const values = fieldsOf("value")(node);
  for (const value of values) {
    analysis.scan(flow, value);
  }
  const change = {
    name: pipe(
      fieldOf("variable")(node),
      Option.map((found) => found.text),
      Option.getOrElse(() => ""),
    ),
    status: valuesStatus(flow, values),
  };
  const body = bodyOf(node);
  const entry = setStatus(change)(flow);
  const looped = analysis.block(entry, body);
  const again = analysis.block(joinAll([entry, setStatus(change)(looped)]), body);
  return joinAll([flow, looped, again]);
};

const evaluated = (analysis: Analysis, node: SyntaxNode, field: string): Step => {
  const expressions = pipe(
    fieldsOf(field)(node),
    Arr.filter(({ named }) => named),
  );
  return (flow) => {
    for (const expression of expressions) {
      analysis.scan(flow, expression);
    }
    return setWrites(arithmeticWrites(expressions))(flow);
  };
};

const cStyleFor: Execute = (analysis, flow, node) => {
  const body = bodyOf(node);
  const test = evaluated(analysis, node, "condition");
  const update = evaluated(analysis, node, "update");
  const entry = pipe(flow, evaluated(analysis, node, "initializer"), test);
  const looped = pipe(analysis.block(entry, body), update, test);
  const again = pipe(analysis.block(joinAll([entry, looped]), body), update, test);
  return joinAll([entry, looped, again]);
};

const isDefaultItem = (item: SyntaxNode): boolean =>
  item.type === BASH_NODE.caseItem &&
  pipe(
    fieldsOf("value")(item),
    Arr.some(({ text }) => text === "*"),
  );

const caseItem = (
  analysis: Analysis,
  flow: Option.Option<Scope>,
  item: SyntaxNode,
): Option.Option<Scope> => {
  for (const value of fieldsOf("value")(item)) {
    analysis.scan(flow, value);
  }
  const statements = pipe(
    item.namedChildren,
    Arr.filter((child) => child.field !== "value"),
  );
  return analysis.block(flow, statements);
};

const caseOf: Execute = (analysis, flow, node) => {
  for (const value of fieldsOf("value")(node)) {
    analysis.scan(flow, value);
  }
  const outcomes = pipe(
    namedOfType(BASH_NODE.caseItem)(node),
    Arr.map((item) => caseItem(analysis, flow, item)),
  );
  if (pipe(node.namedChildren, Arr.some(isDefaultItem))) {
    return joinAll(outcomes);
  }
  return joinAll([flow, ...outcomes]);
};

const redirected: Execute = (analysis, flow, node) => {
  for (const redirect of fieldsOf("redirect")(node)) {
    analysis.scan(flow, redirect);
  }
  return Option.match(fieldOf("body")(node), {
    onNone: () => flow,
    onSome: (body) => analysis.exec(flow, body),
  });
};

const list: Execute = (analysis, flow, node) => {
  const [left, right] = statementsOf(node.children);
  const first = Option.match(Option.fromNullishOr(left), {
    onNone: () => flow,
    onSome: (found) => analysis.exec(flow, found),
  });
  const second = Option.match(Option.fromNullishOr(right), {
    onNone: () => first,
    onSome: (found) => analysis.exec(first, found),
  });
  return joinAll([first, second]);
};

/** @hime5 fu4-bash-checks.flow.statements-handlers */
export const STATEMENT_HANDLERS: ReadonlyMap<string, Execute> = new Map<string, Execute>([
  [BASH_NODE.ifStatement, branch],
  [BASH_NODE.whileStatement, loop],
  [BASH_NODE.forStatement, forIn],
  [BASH_NODE.cStyleForStatement, cStyleFor],
  [BASH_NODE.caseStatement, caseOf],
  [BASH_NODE.redirectedStatement, redirected],
  [BASH_NODE.list, list],
]);

import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, pipe } from "effect";

import { BASH_NODE } from "./bash-node.ts";

/** @hime5 fu4-bash-checks.nodes.branch-clauses */
const CLAUSES = new Set<string>([BASH_NODE.elifClause, BASH_NODE.elseClause]);

/** @hime5 fu4-bash-checks.nodes.split */
interface Split {
  readonly condition: readonly SyntaxNode[];
  readonly body: readonly SyntaxNode[];
}

export const statementsOf = (nodes: readonly SyntaxNode[]): readonly SyntaxNode[] =>
  pipe(
    nodes,
    Arr.filter((node) => node.named && node.type !== BASH_NODE.comment && !CLAUSES.has(node.type)),
  );

export const splitAtThen = (node: SyntaxNode): Split => {
  const index = pipe(
    node.children,
    Arr.findFirstIndex((child) => !child.named && child.type === "then"),
    Option.getOrElse(() => node.children.length),
  );
  return {
    condition: statementsOf(Arr.take(node.children, index)),
    body: statementsOf(Arr.drop(node.children, index)),
  };
};

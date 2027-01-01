import { pathAt } from "@r_masseater/quinvaro";
import { Array as Arr, Option, pipe } from "effect";

import type { SyntaxNode } from "#/engine/index.ts";

/** @hime5 fu4-rule-kit.yamlpath.mappings */
const MAPPINGS = new Set(["block_mapping", "flow_mapping"]);

/** @hime5 fu4-rule-kit.yamlpath.sequences */
const SEQUENCES = new Set(["block_sequence", "flow_sequence"]);

/** @hime5 fu4-rule-kit.yamlpath.containers */
const CONTAINERS = new Set(["block_node", "flow_node"]);

/** @hime5 fu4-rule-kit.yamlpath.blocks */
const BLOCKS = new Set([
  "block_node",
  "block_mapping",
  "block_mapping_pair",
  "block_sequence",
  "block_sequence_item",
]);

/** @hime5 fu4-rule-kit.yamlpath.quoted */
const QUOTED = new Set(["single_quote_scalar", "double_quote_scalar"]);

export const isMapping = (node: SyntaxNode): boolean => MAPPINGS.has(node.type);

export const isSequence = (node: SyntaxNode): boolean => SEQUENCES.has(node.type);

export const isContainer = (node: SyntaxNode): boolean => CONTAINERS.has(node.type);

export const isQuoted = (node: SyntaxNode): boolean => QUOTED.has(node.type);

export const isComment = (node: SyntaxNode): boolean => node.type === "comment";

export const endOf = (node: SyntaxNode): number => {
  if (!BLOCKS.has(node.type)) {
    return node.end;
  }
  return pipe(
    node.children,
    Arr.findLast((child) => !isComment(child)),
    Option.match({ onNone: () => node.end, onSome: endOf }),
  );
};

export const namedWhere =
  (predicate: (node: SyntaxNode) => boolean) =>
  (node: SyntaxNode): Option.Option<SyntaxNode> =>
    pipe(node.namedChildren, Arr.findFirst(predicate));

/** @hime5 fu4-rule-kit.yamlpath.syntax-tree */
const SYNTAX_TREE: Parameters<typeof pathAt<SyntaxNode>>[0] = {
  children: (node) => node.namedChildren,
  span: ({ start, end }) => ({ start, end }),
};

export const nodesAt =
  (offset: number) =>
  (root: SyntaxNode): readonly SyntaxNode[] =>
    pathAt(SYNTAX_TREE)(root, offset);

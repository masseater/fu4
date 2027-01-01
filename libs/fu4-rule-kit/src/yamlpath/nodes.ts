import { Array as Arr, Option, pipe } from "effect";

import type { SyntaxNode } from "#/engine/index.ts";

/** @hime5 fu4-rule-kit.yamlpath.node-property-by-name */
const PROPERTY_NODE = { alias: "alias", anchor: "anchor", comment: "comment", tag: "tag" } as const;

/** @hime5 fu4-rule-kit.yamlpath.mappings */
const MAPPINGS = new Set(["block_mapping", "flow_mapping"]);

/** @hime5 fu4-rule-kit.yamlpath.sequences */
const SEQUENCES = new Set(["block_sequence", "flow_sequence"]);

/** @hime5 fu4-rule-kit.yamlpath.pairs */
const PAIRS = new Set(["block_mapping_pair", "flow_pair"]);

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

export const isPair = (node: SyntaxNode): boolean => PAIRS.has(node.type);

export const isContainer = (node: SyntaxNode): boolean => CONTAINERS.has(node.type);

export const isQuoted = (node: SyntaxNode): boolean => QUOTED.has(node.type);

export const isAnchor = (node: SyntaxNode): boolean => node.type === PROPERTY_NODE.anchor;

export const isProperty = (node: SyntaxNode): boolean =>
  isAnchor(node) || node.type === PROPERTY_NODE.tag;

export const isAlias = (node: SyntaxNode): boolean => node.type === PROPERTY_NODE.alias;

export const isComment = (node: SyntaxNode): boolean => node.type === PROPERTY_NODE.comment;

export const isContent = (node: SyntaxNode): boolean => !isProperty(node) && !isComment(node);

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

export const childAt =
  (index: number) =>
  (node: SyntaxNode): Option.Option<SyntaxNode> =>
    Arr.get(node.children, index);

export const namedWhere =
  (predicate: (node: SyntaxNode) => boolean) =>
  (node: SyntaxNode): Option.Option<SyntaxNode> =>
    pipe(node.namedChildren, Arr.findFirst(predicate));

export const contentOf = (node: SyntaxNode): Option.Option<SyntaxNode> => {
  if (isContainer(node)) {
    return namedWhere(isContent)(node);
  }
  return Option.some(node);
};

export const parentOf = (node: SyntaxNode): Option.Option<SyntaxNode> =>
  Option.fromNullishOr(node.parent);

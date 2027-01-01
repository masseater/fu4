import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { isContainer, namedWhere } from "@r_masseater/fu4-rule-kit/yamlpath";
import { Array as Arr, Option } from "effect";

/** @hime5 fu4-zizmor-documents.yamlpath.node-property-by-name */
const PROPERTY_NODE = { alias: "alias", anchor: "anchor", comment: "comment", tag: "tag" } as const;

/** @hime5 fu4-zizmor-documents.yamlpath.pairs */
const PAIRS = new Set(["block_mapping_pair", "flow_pair"]);

export const isPair = (node: SyntaxNode): boolean => PAIRS.has(node.type);

export const isAnchor = (node: SyntaxNode): boolean => node.type === PROPERTY_NODE.anchor;

export const isProperty = (node: SyntaxNode): boolean =>
  isAnchor(node) || node.type === PROPERTY_NODE.tag;

export const isAlias = (node: SyntaxNode): boolean => node.type === PROPERTY_NODE.alias;

export const isComment = (node: SyntaxNode): boolean => node.type === PROPERTY_NODE.comment;

export const isContent = (node: SyntaxNode): boolean => !isProperty(node) && !isComment(node);

export const childAt =
  (index: number) =>
  (node: SyntaxNode): Option.Option<SyntaxNode> =>
    Arr.get(node.children, index);

export const contentOf = (node: SyntaxNode): Option.Option<SyntaxNode> => {
  if (isContainer(node)) {
    return namedWhere(isContent)(node);
  }
  return Option.some(node);
};

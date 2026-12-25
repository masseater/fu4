import { pathAt } from "@r_masseater/quinvaro";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { lineStartsOf } from "#/fu4.ts";
import type { Source, SyntaxNode } from "#/fu4.ts";
import { anyWithin, descendants } from "#/syntax/index.ts";

import { isAnchor, isComment, isContainer, isContent, namedWhere, parentOf } from "./nodes.ts";

/** @hime5 fu4-rules.yamlpath-document.none */
const NONE = 0;

/** @hime5 fu4-rules.yamlpath-document.name-start */
const NAME_START = 1;

/** @hime5 fu4-rules.yamlpath-document.utf8-encoder */
const encoder = new TextEncoder();

/** @hime5 fu4-rules.yamlpath-document.anchor */
export interface Anchor {
  readonly name: string;
  readonly start: number;
  readonly target: SyntaxNode;
}

/** @hime5 fu4-rules.yamlpath-document.point */
export interface Point {
  readonly row: number;
  readonly column: number;
}

/** @hime5 fu4-rules.yamlpath-document.document */
export interface Document {
  readonly text: string;
  readonly root: SyntaxNode;
  readonly top: SyntaxNode;
  readonly anchors: readonly Anchor[];
  readonly lineStarts: readonly number[];
}

const anchorOf = (anchor: SyntaxNode): Option.Option<Anchor> =>
  pipe(
    parentOf(anchor),
    Option.flatMap(namedWhere(isContent)),
    Option.map((target) => ({
      name: Str.slice(NAME_START)(anchor.text),
      start: anchor.start,
      target,
    })),
  );

const topOf = (root: SyntaxNode): Result.Result<SyntaxNode, string> =>
  pipe(
    namedWhere((child) => child.type === "document")(root),
    Option.flatMap(namedWhere(isContainer)),
    Result.fromOption(() => "document has no block_node or flow_node"),
  );

const hasError = anyWithin((node) => node.isError || node.isMissing);

/** @hime5 fu4-rules.yamlpath-document.cache */
const cache = new WeakMap<Source, Result.Result<Document, string>>();

const build = (source: Source): Result.Result<Document, string> => {
  const root = Option.fromNullishOr(source.syntax);
  if (Option.isNone(root) || hasError(root.value)) {
    return Result.fail("input is not valid YAML");
  }
  return Result.map(topOf(root.value), (top) => ({
    text: source.text,
    root: root.value,
    top,
    anchors: pipe(
      descendants(root.value),
      Arr.filter(isAnchor),
      Arr.flatMap((anchor) => Option.toArray(anchorOf(anchor))),
    ),
    lineStarts: lineStartsOf(source.text),
  }));
};

export const documentOf = (source: Source): Result.Result<Document, string> =>
  cache.getOrInsertComputed(source, () => build(source));

export const resolveAnchor =
  (document: Document) =>
  (name: string, position: number): Option.Option<SyntaxNode> =>
    pipe(
      document.anchors,
      Arr.filter((anchor) => anchor.name === name && anchor.start < position),
      Arr.last,
      Option.map((anchor) => anchor.target),
    );

export const pointOf =
  (document: Document) =>
  (offset: number): Point => {
    const row = pipe(
      document.lineStarts,
      Arr.findLastIndex((start) => start <= offset),
      Option.getOrElse(() => NONE),
    );
    const start = Option.getOrElse(Arr.get(document.lineStarts, row), () => NONE);
    const column = encoder.encode(Str.slice(start, offset)(document.text)).length;
    return { row, column };
  };

/** @hime5 fu4-rules.yamlpath.syntax-tree */
const SYNTAX_TREE: Parameters<typeof pathAt<SyntaxNode>>[0] = {
  children: (node) => node.namedChildren,
  span: ({ start, end }) => ({ start, end }),
};

/** @hime5 fu4-rules.yamlpath.one-node */
const ONE_NODE = 1;

export const nodesAt =
  (offset: number) =>
  (root: SyntaxNode): readonly SyntaxNode[] =>
    pathAt(SYNTAX_TREE)(root, offset);

const containing =
  (offset: number) =>
  (root: SyntaxNode): Option.Option<SyntaxNode> =>
    Arr.last(Arr.drop(nodesAt(offset)(root), ONE_NODE));

export const offsetInsideComment =
  (document: Document) =>
  (offset: number): boolean =>
    Option.exists(containing(offset)(document.root), isComment);

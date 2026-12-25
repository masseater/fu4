import { once, pathAt } from "@r_masseater/quinvaro";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { lineStartsOf } from "#/fu4.ts";
import type { Position, Source, SyntaxNode } from "#/fu4.ts";
import { descendants } from "#/syntax/index.ts";

import { isAnchor, isComment, isContainer, isContent, namedWhere, parentOf } from "./nodes.ts";

/** @hime5 fu4-rules.yamlpath-document.first */
const FIRST = 1;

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
  readonly positionOf: Source["positionOf"];
}

/** @hime5 fu4-rules.yamlpath-document.fault */
export interface Fault {
  readonly at: Position;
  readonly message: string;
}

/** @hime5 fu4-rules.yamlpath-document.file-start */
const FILE_START: Position = { line: FIRST, column: FIRST };

/** @hime5 fu4-rules.yamlpath-document.empty-file */
export const EMPTY_FILE: Fault = { at: FILE_START, message: "the file is empty" };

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

const topOf = (root: SyntaxNode): Result.Result<SyntaxNode, Fault> =>
  pipe(
    namedWhere((child) => child.type === "document")(root),
    Option.flatMap(namedWhere(isContainer)),
    Result.fromOption(() => EMPTY_FILE),
  );

const brokenAt = (source: Source): Position =>
  pipe(
    Option.toArray(Option.fromNullishOr(source.syntax)),
    Arr.flatMap(descendants),
    Arr.findFirst(({ isError, isMissing }) => isError || isMissing),
    Option.match({ onNone: () => FILE_START, onSome: ({ start }) => source.positionOf(start) }),
  );

const anchorsIn = (root: SyntaxNode): readonly Anchor[] =>
  pipe(
    descendants(root),
    Arr.filter(isAnchor),
    Arr.flatMap((anchor) => Option.toArray(anchorOf(anchor))),
  );

/** @hime5 fu4-rules.yamlpath-document.cache */
const cache = new WeakMap<Source, Result.Result<Document, Fault>>();

const build = (source: Source): Result.Result<Document, Fault> => {
  const root = Option.fromNullishOr(source.syntax);
  if (Option.isNone(root) || root.value.hasError) {
    return Result.fail({ at: brokenAt(source), message: "something here is not valid YAML" });
  }
  const anchors = once(() => anchorsIn(root.value));
  return Result.map(topOf(root.value), (top) => ({
    text: source.text,
    root: root.value,
    top,
    get anchors(): readonly Anchor[] {
      return anchors();
    },
    lineStarts: lineStartsOf(source.text),
    positionOf: source.positionOf,
  }));
};

export const documentOf = (source: Source): Result.Result<Document, Fault> =>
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
    const { line, column } = document.positionOf(offset);
    const before = Str.slice(offset - column + FIRST, offset)(document.text);
    return { row: line - FIRST, column: encoder.encode(before).length };
  };

const isAfterHash =
  (document: Document) =>
  (offset: number): boolean => {
    const { column } = document.positionOf(offset);
    return Str.includes("#")(Str.slice(offset - column + FIRST, offset + FIRST)(document.text));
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
    isAfterHash(document)(offset) && Option.exists(containing(offset)(document.root), isComment);

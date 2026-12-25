import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { SyntaxNode } from "#/fu4.ts";

import type { Document } from "./document.ts";
import { isComment } from "./nodes.ts";

/** @hime5 fu4-rules.yamlpath-feature.none */
const NONE = 0;

/** @hime5 fu4-rules.yamlpath-feature.next */
const NEXT = 1;

/** @hime5 fu4-rules.yamlpath-feature.space */
const SPACE = " ";

const indentStart = (before: string, lineStart: number, fallback: number): number => {
  if (Str.isEmpty(Str.replaceAll(SPACE, "")(Str.slice(lineStart)(before)))) {
    return lineStart;
  }
  return fallback;
};

export const withLeadingWhitespace =
  (document: Document) =>
  (node: SyntaxNode): string => {
    const before = Str.slice(NONE, node.start)(document.text);
    const lineStart = Option.match(Str.lastIndexOf("\n")(before), {
      onNone: () => node.start,
      onSome: (index) => index + NEXT,
    });
    const start = indentStart(before, lineStart, node.start);
    return Str.slice(start, node.end)(document.text);
  };

/** @hime5 fu4-rules.yamlpath-feature.lines */
interface Lines {
  readonly start: number;
  readonly end: number;
}

const linesOf = ({ lineStarts, positionOf }: Document, node: SyntaxNode): Lines => {
  const { line: next } = positionOf(node.end);
  return {
    start: node.start - positionOf(node.start).column + NEXT,
    end: Option.getOrElse(Arr.get(lineStarts, next), () => Infinity),
  };
};

const commentsWithin =
  (lines: Lines) =>
  (node: SyntaxNode): readonly SyntaxNode[] => {
    if (node.end < lines.start || node.start >= lines.end) {
      return [];
    }
    const own = pipe(
      node.namedChildren,
      Arr.filter(
        (child) => isComment(child) && child.start >= lines.start && child.end < lines.end,
      ),
    );
    return [...own, ...pipe(node.children, Arr.flatMap(commentsWithin(lines)))];
  };

export const featureComments =
  (document: Document) =>
  (node: SyntaxNode): readonly SyntaxNode[] =>
    commentsWithin(linesOf(document, node))(document.root);

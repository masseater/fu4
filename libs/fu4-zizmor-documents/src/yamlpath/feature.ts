import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { isComment } from "@r_masseater/fu4-rule-kit/yamlpath";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { wholeLines } from "./document.ts";
import type { Document } from "./document.ts";

/** @hime5 fu4-zizmor-documents.yamlpath.none */
const NONE = 0;

/** @hime5 fu4-zizmor-documents.yamlpath.next */
const NEXT = 1;

/** @hime5 fu4-zizmor-documents.yamlpath.space */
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

const commentsWithin =
  (lines: ReturnType<ReturnType<typeof wholeLines>>) =>
  (node: SyntaxNode): readonly SyntaxNode[] => {
    if (node.end < lines.start || node.start > lines.end) {
      return [];
    }
    const own = pipe(
      node.namedChildren,
      Arr.filter(
        (child) => isComment(child) && child.start >= lines.start && child.end <= lines.end,
      ),
    );
    return [...own, ...pipe(node.children, Arr.flatMap(commentsWithin(lines)))];
  };

export const featureComments =
  (document: Document) =>
  (node: SyntaxNode): readonly SyntaxNode[] =>
    commentsWithin(wholeLines(document)(node))(document.root);

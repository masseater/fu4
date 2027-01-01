import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, pipe } from "effect";

import { wholeLines } from "./document.ts";
import type { Document } from "./document.ts";
import { isComment } from "./nodes.ts";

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

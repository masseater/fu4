import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, pipe } from "effect";

import type { Finding } from "#/findings/index.ts";
import { hasError } from "#/nodes/index.ts";

export const soundIn = (root: SyntaxNode, findings: readonly Finding[]): readonly Finding[] => {
  const cut = pipe(
    root.children,
    Arr.findFirst(hasError),
    Option.match({ onNone: () => root.start, onSome: ({ start }) => start }),
  );
  return pipe(
    findings,
    Arr.filter(({ start }) => start < cut),
  );
};

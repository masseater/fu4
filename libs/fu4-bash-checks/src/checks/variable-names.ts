import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { descendants, descendantsOfType } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, String as Str, pipe } from "effect";

import { BASH_NODE, flagsOf, hasAllexport } from "#/nodes/index.ts";

import { INTERNAL_VARIABLES } from "./internal-variables.ts";

const declaresAssociative = (node: SyntaxNode): boolean =>
  node.type === BASH_NODE.declarationCommand && Str.includes("A")(flagsOf("-")(node));

export const associativeNames = (root: SyntaxNode): ReadonlySet<string> => {
  const names = pipe(
    descendants(root),
    Arr.filter(declaresAssociative),
    Arr.flatMap(descendantsOfType(BASH_NODE.variableName)),
    Arr.map(({ text }) => text),
  );
  return new Set(names);
};

const isReportedUnused = (name: string): boolean =>
  !INTERNAL_VARIABLES.has(name) && !Str.startsWith("_")(name);

export const unusedReported = (root: SyntaxNode): ((name: string) => boolean) => {
  if (hasAllexport(root)) {
    return () => false;
  }
  return isReportedUnused;
};

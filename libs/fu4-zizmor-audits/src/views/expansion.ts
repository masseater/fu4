import { matchesPattern } from "@r_masseater/fu4-expression-tree/contexts";
import type { ContextExpr } from "@r_masseater/fu4-expression-tree/nodes";
import { Array as Arr, pipe } from "effect";

import { extractAllFenced } from "#/expressions/index.ts";

import type { Expansion, MatrixView } from "./step.ts";

export const isStaticExpansion = (expansion: Expansion): boolean =>
  Arr.isReadonlyArrayEmpty(extractAllFenced(expansion.value));

export const hasIndirectExpansions = (matrix: MatrixView): boolean =>
  matrix.indirectlyExpanded || matrix.indirectInclusions;

export const expandsToStaticValues =
  (matrix: MatrixView) =>
  (context: ContextExpr): boolean => {
    if (matrix.indirectlyExpanded) {
      return false;
    }
    return !pipe(
      matrix.expansions,
      Arr.some(
        (expansion) => matchesPattern(expansion.path)(context) && !isStaticExpansion(expansion),
      ),
    );
  };

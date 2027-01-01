import { matchesPattern } from "@r_masseater/fu4-expression-tree/contexts";
import type { ContextExpr } from "@r_masseater/fu4-expression-tree/model";
import { literalItems } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import type { LoE } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import type { Matrix, MatrixRow, MatrixValue } from "@r_masseater/fu4-zizmor-documents/workflow";
import { Array as Arr, Match, pipe } from "effect";

import { extractAllFenced } from "#/expressions/index.ts";

import type { Expansion, MatrixView } from "./step.ts";

const walkPath =
  (path: string) =>
  (tree: MatrixValue): readonly Expansion[] =>
    Match.value(tree).pipe(
      Match.discriminatorsExhaustive("kind")({
        null: (): readonly Expansion[] => [],
        scalar: ({ text }) => [{ path, value: text }],
        array: ({ items }) => pipe(items, Arr.flatMap(walkPath(path))),
        object: ({ entries }) =>
          pipe(
            entries,
            Arr.flatMap(([key, value]) => walkPath(`${path}.${key}`)(value)),
          ),
      }),
    );

const expand = (values: MatrixRow): readonly Expansion[] =>
  pipe(
    values,
    Arr.flatMap(([key, value]) => walkPath(`matrix.${key}`)(value)),
  );

const sameExpansion = (left: Expansion, right: Expansion): boolean =>
  left.path === right.path && left.value === right.value;

const dimensionRow = (
  dimensions: readonly (readonly [string, LoE<readonly MatrixValue[]>])[],
): MatrixRow =>
  pipe(
    dimensions,
    Arr.map(([key, value]): readonly [string, MatrixValue] => {
      if (value.type === "expr") {
        return [key, { kind: "scalar", text: value.raw }];
      }
      return [key, { kind: "array", items: value.value }];
    }),
  );

/** @hime5 fu4-zizmor-audits.views.expression-matrix */
const EXPRESSION_MATRIX: MatrixView = {
  expansions: [],
  indirectlyExpanded: true,
  indirectInclusions: false,
};

const literalMatrix = (inner: Matrix): MatrixView => {
  if (inner.dimensions.type === "expr") {
    return EXPRESSION_MATRIX;
  }
  const expanded = expand(dimensionRow(inner.dimensions.value));
  const excluded = pipe(literalItems(inner.exclude), Arr.flatMap(expand));
  const kept = pipe(
    expanded,
    Arr.filter(
      (each) =>
        !pipe(
          excluded,
          Arr.some((other) => sameExpansion(each, other)),
        ),
    ),
  );
  const included = pipe(literalItems(inner.include), Arr.flatMap(expand));
  return {
    expansions: [...kept, ...included],
    indirectlyExpanded: false,
    indirectInclusions: inner.include.type === "expr",
  };
};

export const matrixView = (matrix: LoE<Matrix>): MatrixView => {
  if (matrix.type === "expr") {
    return EXPRESSION_MATRIX;
  }
  return literalMatrix(matrix.value);
};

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

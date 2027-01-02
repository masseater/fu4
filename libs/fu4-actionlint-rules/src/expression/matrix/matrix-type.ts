import {
  ANY,
  loose,
  merge,
  mergeAll,
  strict,
} from "@r_masseater/fu4-expression-checker/value-types";
import type { ExprType, ObjectType } from "@r_masseater/fu4-expression-checker/value-types";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type {
  Matrix,
  MatrixCombination,
  MatrixCombinations,
  MatrixRow,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Predicate, Record as Rec } from "effect";

import {
  allIn,
  allOf,
  andThen,
  checkArrayExpr,
  checkObjectExpr,
  checkObjectType,
  checkOne,
  expecting,
  KEY,
  mapChecked,
  rawType,
  sound,
} from "#/expression/expression-text/index.ts";
import type { Checked, ExprEnv, Maybe } from "#/expression/expression-text/index.ts";

import { elemOf, expanded, isObject, withProp } from "./matrix-props.ts";

const fromExpression = (env: ExprEnv, text: Text): Checked<ObjectType> =>
  pipe(
    checkObjectExpr(env)(text, "matrix", KEY),
    mapChecked((type) =>
      pipe(
        type,
        Option.filter(isObject),
        Option.match({ onNone: () => loose(), onSome: expanded }),
      ),
    ),
  );

const rowType =
  (env: ExprEnv) =>
  (row: MatrixRow): Checked<ExprType> =>
    Option.match(Option.fromNullishOr(row.expression), {
      onNone: () => pipe(row.values, Arr.map(rawType(env)), allOf, mapChecked(mergeAll)),
      onSome: (expression) =>
        pipe(
          checkArrayExpr(env)(expression, "matrix row", KEY),
          mapChecked((type) =>
            pipe(
              type,
              Option.flatMap(elemOf),
              Option.getOrElse(() => ANY),
            ),
          ),
        ),
    });

const checkExcludeExpression = (env: ExprEnv, expression: Text): readonly Finding[] =>
  pipe(
    checkArrayExpr(env)(expression, "exclude", KEY),
    mapChecked(Option.flatMap(elemOf)),
    expecting((elem) => checkObjectType(expression, "exclude")(elem).findings),
  );

const checkCombination =
  (env: ExprEnv): Check<MatrixCombination> =>
  ({ expression, assigns }) => {
    if (Predicate.isNotUndefined(expression)) {
      return checkObjectExpr(env)(expression, "exclude", KEY).findings;
    }
    return pipe(
      Rec.values(assigns),
      Arr.flatMap(({ value }) => rawType(env)(value).findings),
    );
  };

const checkExclude =
  (env: ExprEnv): Check<MatrixCombinations> =>
  ({ expression, combinations }) => {
    if (Predicate.isNotUndefined(expression)) {
      return checkExcludeExpression(env, expression);
    }
    return pipe(combinations, Arr.flatMap(checkCombination(env)));
  };

const includeExpression = (env: ExprEnv, base: ObjectType, expression: Text): Checked<ObjectType> =>
  pipe(
    checkOne(env)(expression, "include", KEY),
    mapChecked((type) =>
      pipe(
        type,
        Option.flatMap(elemOf),
        Option.map((elem) => merge(base)(elem)),
        Option.filter(isObject),
        Option.getOrElse(() => loose()),
      ),
    ),
  );

const withInclude =
  (env: ExprEnv, { expression, combinations }: MatrixCombinations) =>
  (base: ObjectType): Checked<ObjectType> => {
    if (Predicate.isNotUndefined(expression)) {
      return includeExpression(env, base, expression);
    }
    const assigns = pipe(
      combinations,
      Arr.filter((combination) => Predicate.isUndefined(combination.expression)),
      Arr.flatMap((combination) => Rec.toEntries(combination.assigns)),
    );
    let out = sound(base);
    for (const [name, assign] of assigns) {
      const { value, findings } = rawType(env)(assign.value);
      out = {
        value: withProp(out.value, name, value),
        findings: [...out.findings, ...findings],
      };
    }
    return out;
  };

const included =
  (env: ExprEnv, include: Maybe<MatrixCombinations>) =>
  (base: ObjectType): Checked<ObjectType> =>
    Option.match(Option.fromNullishOr(include), {
      onNone: () => sound(base),
      onSome: (found) => withInclude(env, found)(base),
    });

export const matrixType =
  (env: ExprEnv) =>
  ({ expression, exclude, rows, include }: Matrix): Checked<ObjectType> => {
    if (Predicate.isNotUndefined(expression)) {
      return fromExpression(env, expression);
    }
    const { value, findings } = pipe(
      rows,
      Rec.map(rowType(env)),
      allIn,
      mapChecked(strict),
      andThen(included(env, include)),
    );
    return { value, findings: [...given(checkExclude(env))(exclude), ...findings] };
  };

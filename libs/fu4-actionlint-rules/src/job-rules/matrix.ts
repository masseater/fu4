import { INPUT_KIND, YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule, YamlKind } from "@r_masseater/fu4-rule-kit/engine";
import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import { describePosition } from "@r_masseater/fu4-rule-kit/yaml";
import type {
  Job,
  Matrix,
  MatrixAssign,
  MatrixCombinations,
  MatrixRow,
  RawValue,
} from "@r_masseater/fu4-workflow-model/model";
import type { Place } from "@r_masseater/fu4-workflow-model/places";
import { findingRule, given, matrixOf, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Predicate, Record as Rec } from "effect";

import { includedOf } from "./matrix-labels.ts";
import { isSubset, rawDescribe, rawEquals } from "./raw-compare.ts";

/** @hime5 fu4-actionlint-rules.job-rules.rows */
type Rows = Readonly<Record<string, readonly RawValue[]>>;

/** @hime5 fu4-actionlint-rules.job-rules.yaml-kinds */
const KINDS: Readonly<Record<RawValue["type"], YamlKind>> = {
  object: YAML_KIND.mapping,
  array: YAML_KIND.sequence,
  string: YAML_KIND.scalar,
};

/** @hime5 fu4-actionlint-rules.job-rules.no-combinations */
const NONE = 0;

const placeOf = ({ line, column, type }: RawValue): Place => ({ line, column, kind: KINDS[type] });

const rowName = (row: MatrixRow): string =>
  pipe(
    Option.fromNullishOr(row.name),
    Option.map((name) => name.value),
    Option.getOrElse(() => ""),
  );

const checkDuplicates = (row: MatrixRow): readonly Finding[] => {
  if (Predicate.isNotUndefined(row.expression)) {
    return [];
  }
  return pipe(
    row.values,
    Arr.flatMap((value, index) =>
      pipe(
        Arr.take(row.values, index),
        Arr.findFirst(rawEquals(value)),
        Option.toArray,
        Arr.map((previous) => ({
          at: placeOf(value),
          message: `duplicate value ${rawDescribe(value)} is found in matrix ${quote(rowName(row))}. the same value is at ${describePosition(previous)}`,
        })),
      ),
    ),
  );
};

const hasExpression = (combinations: MatrixCombinations): boolean =>
  Predicate.isNotUndefined(combinations.expression) ||
  pipe(
    combinations.combinations,
    Arr.some((combination) => Predicate.isNotUndefined(combination.expression)),
  );

const withValue = (rows: Rows, name: string, value: RawValue): Rows => {
  const row = Option.getOrElse(Rec.get(rows, name), (): readonly RawValue[] => []);
  if (pipe(row, Arr.some(rawEquals(value)))) {
    return rows;
  }
  return Rec.set(rows, name, Arr.append(row, value));
};

const knownRows = (matrix: Matrix, ignored: readonly string[]): Rows => {
  const declared = pipe(
    matrix.rows,
    Rec.filter((_row, name) => !Arr.contains(ignored, name)),
    Rec.map((row) => row.values),
  );
  let rows = declared;
  for (const [name, assign] of includedOf(matrix)) {
    if (!Arr.contains(ignored, name)) {
      rows = withValue(rows, name, assign.value);
    }
  }
  return rows;
};

const checkAssign =
  (rows: Rows) =>
  (key: string, assign: MatrixAssign): readonly Finding[] =>
    Option.match(Rec.get(rows, key), {
      onNone: () => [
        {
          at: assign.key,
          message: `${quote(key)} in "exclude" section does not exist in matrix. available matrix configurations are ${sortedQuotes(Rec.keys(rows))}`,
        },
      ],
      onSome: (values) =>
        when(
          !pipe(
            values,
            Arr.some((value) => isSubset(value)(assign.value)),
          ),
          () => ({
            at: placeOf(assign.value),
            message: `value ${rawDescribe(assign.value)} in "exclude" does not match in matrix ${quote(key)} combinations. possible values are ${pipe(values, Arr.map(rawDescribe), Arr.join(", "))}`,
          }),
        ),
    });

const isEmptyMatrix = (matrix: Matrix): boolean =>
  Rec.isEmptyRecord(matrix.rows) && Arr.isReadonlyArrayEmpty(includedOf(matrix));

const isSkipped = (matrix: Matrix, exclude: MatrixCombinations): boolean =>
  exclude.combinations.length === NONE ||
  Option.exists(Option.fromNullishOr(matrix.include), hasExpression);

const ignoredOf = (matrix: Matrix): readonly string[] =>
  pipe(
    Rec.toEntries(matrix.rows),
    Arr.filter(([, row]) => Predicate.isNotUndefined(row.expression)),
    Arr.map(([name]) => name),
  );

const checkExclude =
  (matrix: Matrix): Check<MatrixCombinations> =>
  (exclude) => {
    if (isSkipped(matrix, exclude)) {
      return [];
    }
    if (isEmptyMatrix(matrix)) {
      return [{ at: matrix, message: '"exclude" section exists but no matrix variation exists' }];
    }
    const ignored = ignoredOf(matrix);
    const check = checkAssign(knownRows(matrix, ignored));
    return pipe(
      exclude.combinations,
      Arr.flatMap((combination) => Rec.toEntries(combination.assigns)),
      Arr.filter(([key]) => !Arr.contains(ignored, key)),
      Arr.flatMap(([key, assign]) => check(key, assign)),
    );
  };

const literalMatrixOf = (job: Job): Option.Option<Matrix> =>
  Option.filter(matrixOf(job), (found) => Predicate.isUndefined(found.expression));

const checkMatrix = (found: Matrix): readonly Finding[] => [
  ...pipe(Rec.values(found.rows), Arr.flatMap(checkDuplicates)),
  ...given(checkExclude(found))(found.exclude),
];

/** @hime5 fu4-actionlint-rules.job-rules.matrix-rule */
export const matrix: Rule = findingRule({
  description: "Reports duplicated matrix values and exclude entries that match nothing",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-matrix-values",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({
    jobPre: (job) => pipe(Option.toArray(literalMatrixOf(job)), Arr.flatMap(checkMatrix)),
  }),
});

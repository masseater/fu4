import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

export interface Checked<Value> {
  readonly value: Value;
  readonly findings: readonly Finding[];
}

/** @hime5 fu4-actionlint-rules.expression.found-type */
export type FoundType = Checked<Option.Option<ExprType>>;

export const sound = <Value>(value: Value): Checked<Value> => ({ value, findings: [] });

export const mapChecked =
  <From, To>(change: (value: From) => To) =>
  ({ value, findings }: Checked<From>): Checked<To> => ({ value: change(value), findings });

export const andThen =
  <From, To>(continued: (value: From) => Checked<To>) =>
  ({ value, findings }: Checked<From>): Checked<To> => {
    const after = continued(value);
    return { value: after.value, findings: [...findings, ...after.findings] };
  };

export const andThenSome = <From, To>(
  continued: (value: From) => Checked<Option.Option<To>>,
): ((checked: Checked<Option.Option<From>>) => Checked<Option.Option<To>>) =>
  andThen(Option.match({ onNone: () => sound(Option.none()), onSome: continued }));

export const expecting =
  <Value>(check: Check<Value>) =>
  ({ value, findings }: Checked<Option.Option<Value>>): readonly Finding[] => [
    ...findings,
    ...pipe(Option.toArray(value), Arr.flatMap(check)),
  ];

const findingsOf = ({ findings }: Checked<unknown>): readonly Finding[] => findings;

export const allOf = <Value>(each: readonly Checked<Value>[]): Checked<readonly Value[]> => ({
  value: pipe(
    each,
    Arr.map(({ value }) => value),
  ),
  findings: pipe(each, Arr.flatMap(findingsOf)),
});

export const allIn = <Value>(
  each: Readonly<Record<string, Checked<Value>>>,
): Checked<Readonly<Record<string, Value>>> => ({
  value: pipe(
    each,
    Rec.map(({ value }) => value),
  ),
  findings: pipe(Rec.values(each), Arr.flatMap(findingsOf)),
});

import { Array as Arr, Option, pipe } from "effect";

import type { Place } from "#/places/index.ts";

/** @hime5 fu4-workflow-model.visiting.finding */
export interface Finding {
  readonly at: Place;
  readonly message: string;
}

export type Check<Checked> = (checked: Checked) => readonly Finding[];

export const when = (holds: boolean, finding: () => Finding): readonly Finding[] => {
  if (holds) {
    return [finding()];
  }
  return [];
};

export const given =
  <Value>(check: Check<Value>): Check<Value | undefined> =>
  (value) =>
    pipe(Option.fromNullishOr(value), Option.toArray, Arr.flatMap(check));

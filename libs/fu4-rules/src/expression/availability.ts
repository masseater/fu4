import { Array as Arr, Order, Record as Rec, pipe } from "effect";

import availability from "#/upstream/availability.json" with { type: "json" };

/** @hime5 fu4-rules.expression-availability.availability */
export interface Availability {
  readonly contexts: readonly string[];
  readonly functions: readonly string[];
}

export type WorkflowKey = keyof typeof availability;

/** @hime5 fu4-rules.expression-availability.keys */
const KEYS: Readonly<Record<WorkflowKey, Availability>> = availability;

export const availableAt = (key: WorkflowKey): Availability => KEYS[key];

const byKey = Order.mapInput(Order.String, ([key]: readonly [string, Availability]) => key);

/** @hime5 fu4-rules.expression-availability.special-functions */
export const SPECIAL: Readonly<Record<string, readonly string[]>> = pipe(
  Arr.sort(Rec.toEntries(KEYS), byKey),
  Arr.flatMap(([key, found]) =>
    pipe(
      found.functions,
      Arr.map((name) => [name, key] as const),
    ),
  ),
  Arr.groupBy(([name]) => name),
  Rec.map((pairs) =>
    pipe(
      pairs,
      Arr.map(([, key]) => key),
    ),
  ),
);

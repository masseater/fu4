import inComposites from "@r_masseater/fu4-github-data/github/action-availability.json" with { type: "json" };
import inWorkflows from "@r_masseater/fu4-github-data/github/availability.json" with { type: "json" };
import { Array as Arr, Order, Record as Rec, pipe } from "effect";

/** @hime5 fu4-expression-checker.availability.availability */
export interface Availability {
  readonly contexts: readonly string[];
  readonly functions: readonly string[];
}

/** @hime5 fu4-expression-checker.availability.special-functions */
export type SpecialFunctions = Readonly<Record<string, readonly string[]>>;

/** @hime5 fu4-expression-checker.availability.key-availability */
export interface KeyAvailability extends Availability {
  readonly special: SpecialFunctions;
}

const byKey = Order.mapInput(Order.String, ([key]: readonly [string, Availability]) => key);

const specialIn = (keys: Readonly<Record<string, Availability>>): SpecialFunctions =>
  pipe(
    Arr.sort(Rec.toEntries(keys), byKey),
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

/** @hime5 fu4-expression-checker.availability.workflow-special-functions */
const WORKFLOW_SPECIAL: SpecialFunctions = specialIn(inWorkflows);

/** @hime5 fu4-expression-checker.availability.composite-special-functions */
const COMPOSITE_SPECIAL: SpecialFunctions = specialIn(inComposites);

/** @hime5 fu4-expression-checker.availability.nowhere */
export const NOWHERE: KeyAvailability = {
  contexts: [],
  functions: [],
  special: WORKFLOW_SPECIAL,
};

const withSpecial =
  (special: SpecialFunctions) =>
  (found: Availability): KeyAvailability => ({ ...found, special });

/** @hime5 fu4-expression-checker.availability.keys */
const KEYS = {
  ...pipe(inWorkflows, Rec.map(withSpecial(WORKFLOW_SPECIAL))),
  ...pipe(inComposites, Rec.map(withSpecial(COMPOSITE_SPECIAL))),
};

export type AvailabilityKey = keyof typeof KEYS;

export const availableAt = (key: AvailabilityKey): KeyAvailability => KEYS[key];

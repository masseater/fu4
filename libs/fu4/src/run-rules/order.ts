import { Array as Arr, Order } from "effect";

/** @hime5 fu4.order.reported */
export interface Reported {
  readonly line?: number | undefined;
  readonly column?: number | undefined;
  readonly message: string;
  readonly rule: string;
}

/** @hime5 fu4.order.no-place */
const NO_PLACE = 0;

/** @hime5 fu4.order.same */
const SAME = 0;

export const orderedBy = <Found extends Reported>(
  fileOf: (found: Found) => string,
): ((found: readonly Found[]) => readonly Found[]) => {
  const order = Order.combineAll<Found>([
    Order.mapInput(Order.String, fileOf),
    Order.mapInput(Order.Number, ({ line }) => line ?? NO_PLACE),
    Order.mapInput(Order.Number, ({ column }) => column ?? NO_PLACE),
    Order.mapInput(Order.String, ({ message }) => message),
    Order.mapInput(Order.String, ({ rule }) => rule),
  ]);
  return (found) =>
    Arr.dedupeAdjacentWith(Arr.sort(found, order), (left, right) => order(left, right) === SAME);
};

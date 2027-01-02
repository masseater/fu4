import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";

import { mergeAll } from "./merge.ts";
import { ANY, BOOL_EXPR, NULL, NUMBER_EXPR, STRING_EXPR, arrayOf, strict } from "./types.ts";
import type { ExprType } from "./types.ts";

/** @hime5 fu4-expression-checker.types.of-json-scalars */
const SCALARS: Readonly<Record<string, ExprType>> = {
  boolean: BOOL_EXPR,
  number: NUMBER_EXPR,
  string: STRING_EXPR,
};

export const ofJson = (value: unknown): ExprType => {
  if (value === null) {
    return NULL;
  }
  if (Arr.isArray(value)) {
    const items: readonly unknown[] = value;
    const types = pipe(
      items,
      Arr.map((item) => ofJson(item)),
    );
    return arrayOf(mergeAll(types));
  }
  if (Predicate.isObject(value)) {
    return strict(
      pipe(
        value,
        Rec.map((prop) => ofJson(prop)),
      ),
    );
  }
  return Option.getOrElse(Rec.get(SCALARS, typeof value), () => ANY);
};

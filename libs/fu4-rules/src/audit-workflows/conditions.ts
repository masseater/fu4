import { Option } from "effect";

import type { If } from "#/audit-workflows/common-model.ts";
import { consteval } from "#/expression-tree/index.ts";

import { parseBare } from "./expressions.ts";

const isStaticallyFalse = (condition: If): boolean => {
  if (condition.type === "bool") {
    return !condition.value;
  }
  return parseBare(condition.raw).pipe(
    Option.flatMap((spanned) => consteval(spanned.expr)),
    Option.exists((value) => value.type === "boolean" && !value.value),
  );
};

/** @hime5 fu4-rules.conditions.evaluated */
const evaluated = new WeakMap<If, boolean>();

export const keepsRunning = (condition: Option.Option<If>): boolean =>
  !Option.exists(condition, (found) => evaluated.getOrInsertComputed(found, isStaticallyFalse));

import { consteval } from "@r_masseater/fu4-expression-tree/evaluation";
import type { If } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import { Option } from "effect";

import { parseBare } from "./extract.ts";

const isStaticallyFalse = (condition: If): boolean => {
  if (condition.type === "bool") {
    return !condition.value;
  }
  return parseBare(condition.raw).pipe(
    Option.flatMap((spanned) => consteval(spanned.expr)),
    Option.exists((value) => value.type === "boolean" && !value.value),
  );
};

/** @hime5 fu4-zizmor-audits.expressions.evaluated */
const evaluated = new WeakMap<If, boolean>();

export const keepsRunning = (condition: Option.Option<If>): boolean =>
  !Option.exists(condition, (found) => evaluated.getOrInsertComputed(found, isStaticallyFalse));

import { Option } from "effect";

import { errorOn } from "#/syntax/index.ts";
import type { Expr, ExprError } from "#/syntax/index.ts";
import type { ExprType } from "#/value-types/index.ts";

import { checkExpr } from "./check-expr.ts";
import type { Scope, TypeEnv } from "./scope.ts";
import { untrusted } from "./untrusted.ts";

/** @hime5 fu4-expression-checker.checker.checked */
export interface Checked {
  readonly type: ExprType;
  readonly errors: readonly ExprError[];
}

export const checkIn =
  (env: TypeEnv) =>
  (expr: Expr): Checked => {
    const tracker = Option.map(Option.liftPredicate(env.untrusted, Boolean), () => untrusted());
    const errors: ExprError[] = [];
    const scope: Scope = {
      env,
      fail: (at, message) => {
        errors.push(errorOn(at)(message));
      },
      check: (node) => {
        for (const found of Option.toArray(tracker)) {
          found.enter(node);
        }
        const type = checkExpr(scope)(node);
        for (const found of Option.toArray(tracker)) {
          found.leave(node);
        }
        return type;
      },
    };
    const type = scope.check(expr);
    const extra = Option.match(tracker, { onNone: () => [], onSome: (found) => found.finish() });
    return { type, errors: [...errors, ...extra] };
  };

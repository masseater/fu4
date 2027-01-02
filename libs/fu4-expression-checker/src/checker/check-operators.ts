import { quote } from "@r_masseater/fu4-rule-kit/text";

import { TOKEN } from "#/syntax/index.ts";
import type { CompareOp, Expr, LogicalOp } from "#/syntax/index.ts";
import {
  ANY,
  BOOL_EXPR,
  NUMBER_EXPR,
  STRING_EXPR,
  assignable,
  describe,
  merge,
} from "#/value-types/index.ts";
import type { ExprType } from "#/value-types/index.ts";

import type { Scope } from "./scope.ts";

export interface Binary<Op> {
  readonly op: Op;
  readonly left: Expr;
  readonly right: Expr;
}

/** @hime5 fu4-expression-checker.checker.scalar-kinds */
const SCALAR = new Set<ExprType["kind"]>(["number", "bool", "string"]);

/** @hime5 fu4-expression-checker.checker.container-kinds */
const CONTAINER = new Set(["object", "array"]);

/** @hime5 fu4-expression-checker.checker.ordered-kinds */
const ORDERED = new Set<ExprType["kind"]>([ANY.kind, NUMBER_EXPR.kind, STRING_EXPR.kind]);

/** @hime5 fu4-expression-checker.checker.unordered-right-kinds */
const UNORDERED_RIGHT = new Set(["null", "bool", "object", "array"]);

/** @hime5 fu4-expression-checker.checker.equality-ops */
const EQUALITY = new Set(["==", "!="]);

/** @hime5 fu4-expression-checker.checker.loose-kinds */
const LOOSE = new Set<ExprType["kind"]>(["any", "null"]);

const equalable = (left: ExprType, right: ExprType): boolean => {
  if (LOOSE.has(left.kind)) {
    return true;
  }
  if (SCALAR.has(left.kind)) {
    return !CONTAINER.has(right.kind);
  }
  if (left.kind === "object") {
    return right.kind === "object" || LOOSE.has(right.kind);
  }
  if (right.kind === "array" && left.kind === "array") {
    return equalable(left.elem, right.elem);
  }
  return LOOSE.has(right.kind);
};

const comparable = (op: CompareOp, left: ExprType, right: ExprType): boolean => {
  if (EQUALITY.has(op)) {
    return equalable(left, right);
  }
  return ORDERED.has(left.kind) && !UNORDERED_RIGHT.has(right.kind);
};

export const checkNot =
  (scope: Scope) =>
  (expr: Expr, operand: Expr): ExprType => {
    const type = scope.check(operand);
    if (!assignable(BOOL_EXPR)(type)) {
      scope.fail(
        expr,
        `type of operand of ! operator ${quote(describe(type))} is not assignable to type "bool"`,
      );
    }
    return BOOL_EXPR;
  };

export const checkCompare =
  (scope: Scope) =>
  (expr: Expr, compare: Binary<CompareOp>): ExprType => {
    const left = scope.check(compare.left);
    const right = scope.check(compare.right);
    if (!comparable(compare.op, left, right)) {
      scope.fail(
        expr,
        `${quote(describe(left))} value cannot be compared to ${quote(describe(right))} value with ${quote(compare.op)} operator`,
      );
    }
    return BOOL_EXPR;
  };

const narrowed =
  (scope: Scope) =>
  (expr: Expr, truthy: boolean): ExprType => {
    if (expr.type === "not") {
      return narrowed(scope)(expr.operand, !truthy);
    }
    if (expr.type !== "logical") {
      return scope.check(expr);
    }
    if ((expr.op === TOKEN.and) === truthy) {
      scope.check(expr.left);
      return scope.check(expr.right);
    }
    return merge(narrowed(scope)(expr.left, expr.op === TOKEN.or))(scope.check(expr.right));
  };

export const checkLogical =
  (scope: Scope) =>
  (logical: Binary<LogicalOp>): ExprType => {
    const left = narrowed(scope)(logical.left, logical.op === TOKEN.or);
    return merge(left)(scope.check(logical.right));
  };

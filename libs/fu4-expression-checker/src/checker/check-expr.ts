import { quote, quotes, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Record as Rec, String as Str } from "effect";

import type { Expr } from "#/syntax/index.ts";
import { ANY, BOOL_EXPR, NULL, NUMBER_EXPR, STRING_EXPR } from "#/value-types/index.ts";
import type { ExprType } from "#/value-types/index.ts";

import { checkArrayDeref } from "./check-array-deref.ts";
import { checkCall } from "./check-call.ts";
import { checkIndex } from "./check-index.ts";
import { checkObjectDeref } from "./check-object-deref.ts";
import { checkCompare, checkLogical, checkNot } from "./check-operators.ts";
import { AVAILABILITY_DOCS } from "./scope.ts";
import type { Scope } from "./scope.ts";

/** @hime5 fu4-expression-checker.checker.literal-types */
const LITERALS: Readonly<Record<string, ExprType>> = {
  null: NULL,
  bool: BOOL_EXPR,
  string: STRING_EXPR,
  int: NUMBER_EXPR,
  float: NUMBER_EXPR,
};

/** @hime5 fu4-expression-checker.checker.only-context */
const ONLY_CONTEXT = 1;

const contextNote = (contexts: readonly string[]): string => {
  if (Arr.isReadonlyArrayEmpty(contexts)) {
    return "no context is available here";
  }
  if (contexts.length === ONLY_CONTEXT) {
    return `available context is ${quotes(contexts)}`;
  }
  return `available contexts are ${quotes(contexts)}`;
};

const contextError = (contexts: readonly string[], name: string): Option.Option<string> => {
  if (Arr.contains(contexts, Str.toLowerCase(name))) {
    return Option.none();
  }
  return Option.some(
    `context ${quote(name)} is not allowed here. ${contextNote(contexts)}. ${AVAILABILITY_DOCS}`,
  );
};

const checkVariable = (scope: Scope, expr: Expr & { readonly type: "variable" }): ExprType =>
  Option.match(Rec.get(scope.env.vars, expr.name), {
    onNone: () => {
      scope.fail(
        expr,
        `undefined variable ${quote(expr.token.value)}. available variables are ${sortedQuotes(Rec.keys(scope.env.vars))}`,
      );
      return ANY;
    },
    onSome: (type) => {
      for (const message of Option.toArray(contextError(scope.env.contexts, expr.name))) {
        scope.fail(expr, message);
      }
      return type;
    },
  });

const checkOperation = (scope: Scope, expr: Expr): ExprType => {
  if (expr.type === "call") {
    return checkCall(scope)({ expr, callee: expr.callee, args: expr.args });
  }
  if (expr.type === "not") {
    return checkNot(scope)(expr, expr.operand);
  }
  if (expr.type === "compare") {
    return checkCompare(scope)(expr, expr);
  }
  if (expr.type === "logical") {
    return checkLogical(scope)(expr);
  }
  return ANY;
};

const checkAccess = (scope: Scope, expr: Expr): ExprType => {
  if (expr.type === "object-deref") {
    return checkObjectDeref(scope)({ expr, receiver: expr.receiver, property: expr.property });
  }
  if (expr.type === "array-deref") {
    return checkArrayDeref(scope)(expr, expr.receiver);
  }
  if (expr.type === "index") {
    return checkIndex(scope)(expr, expr.operand, expr.index);
  }
  return checkOperation(scope, expr);
};

export const checkExpr =
  (scope: Scope) =>
  (expr: Expr): ExprType => {
    if (expr.type === "variable") {
      return checkVariable(scope, expr);
    }
    return Option.getOrElse(Rec.get(LITERALS, expr.type), () => checkAccess(scope, expr));
  };

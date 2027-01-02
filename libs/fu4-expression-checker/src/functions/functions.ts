import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import type { Expr } from "#/syntax/index.ts";
import { ANY, BOOL_EXPR, STRING_EXPR, arrayOf, describe } from "#/value-types/index.ts";
import type { ExprType } from "#/value-types/index.ts";

/** @hime5 fu4-expression-checker.functions.signature */
export interface Signature {
  readonly name: string;
  readonly ret: ExprType;
  readonly params: readonly ExprType[];
  readonly variadic: boolean;
  readonly constant: boolean;
}

/** @hime5 fu4-expression-checker.functions.shape */
interface Shape {
  readonly variadic?: boolean;
  readonly constant?: boolean;
}

/** @hime5 fu4-expression-checker.functions.strings */
const STRINGS = arrayOf(STRING_EXPR);

/** @hime5 fu4-expression-checker.functions.pure */
const PURE: Shape = { constant: true };

/** @hime5 fu4-expression-checker.functions.impure */
const IMPURE: Shape = { constant: false };

const signature =
  (name: string, ret: ExprType, ...params: readonly ExprType[]) =>
  (shape: Shape): Signature => ({
    name,
    ret,
    params,
    variadic: shape.variadic ?? false,
    constant: shape.constant ?? false,
  });

/** @hime5 fu4-expression-checker.functions.functions */
export const FUNCTIONS: Readonly<Record<string, readonly Signature[]>> = {
  contains: [
    signature("contains", BOOL_EXPR, STRING_EXPR, STRING_EXPR)(PURE),
    signature("contains", BOOL_EXPR, arrayOf(ANY), ANY)(PURE),
  ],
  startswith: [signature("startsWith", BOOL_EXPR, STRING_EXPR, STRING_EXPR)(PURE)],
  endswith: [signature("endsWith", BOOL_EXPR, STRING_EXPR, STRING_EXPR)(PURE)],
  format: [signature("format", STRING_EXPR, STRING_EXPR, ANY)({ variadic: true, constant: true })],
  join: [
    signature("join", STRING_EXPR, STRINGS, STRING_EXPR)(PURE),
    signature("join", STRING_EXPR, STRINGS)(PURE),
  ],
  tojson: [signature("toJSON", STRING_EXPR, ANY)(PURE)],
  fromjson: [signature("fromJSON", ANY, STRING_EXPR)(IMPURE)],
  hashfiles: [
    signature("hashFiles", STRING_EXPR, STRING_EXPR)({ variadic: true, constant: false }),
  ],
  success: [signature("success", BOOL_EXPR)(IMPURE)],
  always: [signature("always", BOOL_EXPR)(IMPURE)],
  cancelled: [signature("cancelled", BOOL_EXPR)(IMPURE)],
  failure: [signature("failure", BOOL_EXPR)(IMPURE)],
  case: [signature("case", ANY, BOOL_EXPR, ANY, ANY)({ variadic: true, constant: true })],
};

export const signaturesOf = (callee: string): Option.Option<readonly Signature[]> =>
  Rec.get(FUNCTIONS, Str.toLowerCase(callee));

/** @hime5 fu4-expression-checker.functions.dots */
const DOTS: Readonly<Record<string, string>> = { true: "...", false: "" };

export const describeSignature = (sig: Signature): string => {
  const params = pipe(sig.params, Arr.map(describe), Arr.join(", "));
  return `${sig.name}(${params}${DOTS[String(sig.variadic)] ?? ""}) -> ${describe(sig.ret)}`;
};

/** @hime5 fu4-expression-checker.functions.literals */
const LITERALS = new Set<Expr["type"]>(["null", "bool", "int", "float", "string"]);

export const isConstant = (expr: Expr): boolean => {
  if (LITERALS.has(expr.type)) {
    return true;
  }
  if (expr.type === "not") {
    return isConstant(expr.operand);
  }
  if (expr.type === "compare" || expr.type === "logical") {
    return isConstant(expr.left) && isConstant(expr.right);
  }
  if (expr.type === "call") {
    return (
      pipe(
        expr.args,
        Arr.every((arg) => isConstant(arg)),
      ) &&
      Option.exists(
        signaturesOf(expr.callee),
        Arr.every((sig) => sig.constant),
      )
    );
  }
  return false;
};

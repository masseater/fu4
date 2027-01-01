import type { Position } from "@r_masseater/fu4-rule-kit/engine";

/** @hime5 fu4-expression-checker.syntax.token */
export const TOKEN = {
  end: "END",
  ident: "IDENT",
  string: "STRING",
  integer: "INTEGER",
  float: "FLOAT",
  openParen: "(",
  closeParen: ")",
  openBracket: "[",
  closeBracket: "]",
  dot: ".",
  not: "!",
  lt: "<",
  le: "<=",
  gt: ">",
  ge: ">=",
  eq: "==",
  ne: "!=",
  and: "&&",
  or: "||",
  star: "*",
  comma: ",",
} as const;

export const COMPARE_OPS = [TOKEN.lt, TOKEN.le, TOKEN.gt, TOKEN.ge, TOKEN.eq, TOKEN.ne] as const;

export type CompareOp = (typeof COMPARE_OPS)[number];

const LOGICAL_OPS = [TOKEN.and, TOKEN.or] as const;

export type LogicalOp = (typeof LOGICAL_OPS)[number];

export type TokenKind = (typeof TOKEN)[keyof typeof TOKEN];

/** @hime5 fu4-expression-checker.syntax.token-type */
export interface Token extends Position {
  readonly kind: TokenKind;
  readonly value: string;
  readonly offset: number;
}

/** @hime5 fu4-expression-checker.syntax.expr-error */
export interface ExprError extends Position {
  readonly message: string;
  readonly offset: number;
  readonly length: number;
}

/** @hime5 fu4-expression-checker.syntax.expr */
export type Expr =
  | { readonly type: "variable"; readonly name: string; readonly token: Token }
  | { readonly type: "null"; readonly token: Token }
  | { readonly type: "bool"; readonly token: Token }
  | { readonly type: "int"; readonly token: Token }
  | { readonly type: "float"; readonly token: Token }
  | { readonly type: "string"; readonly value: string; readonly token: Token }
  | {
      readonly type: "object-deref";
      readonly receiver: Expr;
      readonly property: string;
      readonly end: Token;
    }
  | { readonly type: "array-deref"; readonly receiver: Expr; readonly end: Token }
  | { readonly type: "index"; readonly operand: Expr; readonly index: Expr; readonly end: Token }
  | { readonly type: "not"; readonly operand: Expr; readonly token: Token }
  | {
      readonly type: "compare";
      readonly op: CompareOp;
      readonly left: Expr;
      readonly right: Expr;
    }
  | {
      readonly type: "logical";
      readonly op: LogicalOp;
      readonly left: Expr;
      readonly right: Expr;
    }
  | {
      readonly type: "call";
      readonly callee: string;
      readonly args: readonly Expr[];
      readonly token: Token;
      readonly end: Token;
    };

const firstToken = (expr: Expr): Token => {
  if (expr.type === "object-deref" || expr.type === "array-deref") {
    return firstToken(expr.receiver);
  }
  if (expr.type === "index") {
    return firstToken(expr.operand);
  }
  if (expr.type === "compare" || expr.type === "logical") {
    return firstToken(expr.left);
  }
  return expr.token;
};

const lastToken = (expr: Expr): Token => {
  if (expr.type === "compare" || expr.type === "logical") {
    return lastToken(expr.right);
  }
  if (expr.type === "not") {
    return lastToken(expr.operand);
  }
  if ("end" in expr) {
    return expr.end;
  }
  return expr.token;
};

export const errorBetween =
  (first: Token, last: Token) =>
  (message: string): ExprError => ({
    message,
    offset: first.offset,
    line: first.line,
    column: first.column,
    length: last.offset + last.value.length - first.offset,
  });

export const errorOn = (expr: Expr): ((message: string) => ExprError) =>
  errorBetween(firstToken(expr), lastToken(expr));

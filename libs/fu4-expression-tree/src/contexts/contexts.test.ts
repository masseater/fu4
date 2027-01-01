import { Option, Result, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import type { ContextExpr, Expr } from "#/model/index.ts";
import { parseExpression } from "#/parser/index.ts";

import { childOf, commutativeMatches, matchesPattern } from "./index.ts";

const exprOf = (text: string): Expr => Result.getOrThrow(parseExpression(text)).expr;

const isContext = (expr: Expr): expr is ContextExpr => expr.type === "context";

test.each([
  ["github.ref", "GITHUB.Ref"],
  ["github['ref']", "github['ref']"],
  ["github[0]", "github[0]"],
  ["contains(github.ref, 'a')", "Contains(GITHUB.ref, 'a')"],
  ["!(github.ref == 'a')", "!(github.ref == 'a')"],
  ["github.ref == 'a'", "'a' == github.ref"],
  ["(github.ref == 'a') && github.sha", "github.sha && ('a' == github.ref)"],
  ["github.run_id < 1", "github.run_id < 1"],
])("%s matches %s", (left, right) => {
  expect(commutativeMatches(exprOf(left))(exprOf(right))).toBe(true);
});

test.each([
  ["github.ref", "github.sha"],
  ["github.ref", "github.event.ref"],
  ["github.ref", "'github.ref'"],
  ["github['ref']", "github['sha']"],
  ["contains(github.ref, 'a')", "startsWith(github.ref, 'a')"],
  ["contains(github.ref, 'a')", "contains(github.ref, 'b')"],
  ["format('a')", "format('a', github.ref)"],
  ["success()", "github.ref"],
  ["!(github.ref == 'a')", "!(github.ref != 'a')"],
  ["!(github.ref == 'a')", "!(github.sha == 'a')"],
  ["!(github.ref == 'a')", "!(github.ref == 'b')"],
  ["!(github.ref == 'a')", "!('a' == github.ref)"],
  ["github.ref == 'a'", "github.ref"],
  ["github.ref", "github.ref == 'a'"],
  ["github.ref == 'a'", "github.ref != 'a'"],
  ["github.ref == 'a'", "github.ref == 'b'"],
  ["github.ref == 'a'", "github.sha == 'a'"],
  ["github.run_id < 1", "1 < github.run_id"],
])("%s does not match %s", (left, right) => {
  expect(commutativeMatches(exprOf(left))(exprOf(right))).toBe(false);
});

test.each(["*", "*.ref", "github.", "github.r f"])(
  "%s is no pattern and names nothing",
  (pattern) => {
    const found = pipe(Option.some(exprOf("github.ref")), Option.filter(isContext));

    expect(Option.isSome(found)).toBe(true);
    expect(Option.exists(found, matchesPattern(pattern))).toBe(false);
    expect(Option.exists(found, childOf(pattern))).toBe(false);
  },
);

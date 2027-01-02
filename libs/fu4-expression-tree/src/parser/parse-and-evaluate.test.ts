import { Option, Result, String as Str, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { consteval, display } from "#/evaluation/index.ts";

import { parseExpression } from "./index.ts";

const shown = (text: string): Option.Option<string> =>
  pipe(
    parseExpression(text),
    Result.getSuccess,
    Option.flatMap(({ expr }) => consteval(expr)),
    Option.map(display),
  );

test.each([
  ["1E-7", "0.0000001"],
  ["format('{0}', 2.5e-10)", "0.00000000025"],
  ["toJSON(1.5)", "1.5"],
  ["format('{0}', fromJSON('[1]'))", "Array"],
  ["format('{0}', fromJSON('{}'))", "Object"],
  [
    'toJSON(fromJSON(\'{"b":[1,"c",null],"a":{}}\'))',
    '{\n  "b": [\n    1,\n    "c",\n    null\n  ],\n  "a": {}\n}',
  ],
  ["join(fromJSON('{\"a\":1}'), '-')", ""],
  ["fromJSON('{}') == 0", "false"],
  ["fromJSON('{}') <= 0", "false"],
  ["fromJSON('{}') >= 0", "false"],
  ["fromJSON('[]') >= 0", "false"],
  ["true > false", "true"],
  ["true == true", "true"],
  ["true == false", "false"],
  ["null == null", "true"],
])("writes %s as zizmor does", (text, value) => {
  expect(shown(text)).toStrictEqual(Option.some(value));
});

test("leaves a search in an object unevaluated", () => {
  expect(shown("contains(fromJSON('{}'), 'b')")).toStrictEqual(Option.none());
});

/** @hime5 fu4-expression-tree.test.parse-and-evaluate.nesting */
const NESTING = 50;

/** @hime5 fu4-expression-tree.test.parse-and-evaluate.outermost */
const OUTERMOST = 1;

const messageOf = (text: string): Option.Option<string> =>
  parseExpression(text).pipe(
    Result.getFailure,
    Option.map(({ message }) => message),
  );

test.each([
  ["", "empty expression"],
  ["  ", "empty expression"],
  ["github.ref ==", "unexpected end of expression"],
  ["github.", "expected an identifier or `*`"],
  ["github['ref'", "expected `]`"],
  ["(github.ref", "expected `)`"],
  ["format('a'", "expected `,` or `)`"],
  ["github.ref github.sha", "unexpected trailing input"],
  ["success(1)", "Invalid function call"],
  ["always(1)", "Invalid function call"],
  ["cancelled(1)", "Invalid function call"],
  ["failure(1)", "Invalid function call"],
  ["hashFiles()", "Invalid function call"],
  [`${Str.repeat(NESTING)("!")}true`, "expression exceeds maximum recursion depth"],
])("refuses %j", (text, message) => {
  expect(messageOf(text)).toStrictEqual(Option.some(message));
});

test.each(["success()", "always()", "cancelled()", "failure()", "hashFiles('a', 'b')"])(
  "reads %s",
  (text) => {
    expect(messageOf(text)).toStrictEqual(Option.none());
  },
);

test("reads an expression that is nested as deep as zizmor reads", () => {
  expect(shown(`${Str.repeat(NESTING - OUTERMOST)("!")}true`)).toStrictEqual(Option.some("false"));
});

test.each(["toJSON(NaN)", "toJSON(Infinity)", "toJSON(-Infinity)"])(
  "leaves %s, which JSON cannot write, unevaluated",
  (text) => {
    expect(shown(text)).toStrictEqual(Option.none());
  },
);

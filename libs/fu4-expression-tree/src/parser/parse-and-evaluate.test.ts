import { Option, Result, pipe } from "effect";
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
])("writes %s as zizmor does", (text, value) => {
  expect(shown(text)).toStrictEqual(Option.some(value));
});

test.each(["toJSON(NaN)", "toJSON(Infinity)", "toJSON(-Infinity)"])(
  "leaves %s, which JSON cannot write, unevaluated",
  (text) => {
    expect(shown(text)).toStrictEqual(Option.none());
  },
);

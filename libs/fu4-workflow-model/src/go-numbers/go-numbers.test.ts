import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { parseGoFloat } from "./go-numbers.ts";

test.each([
  ["inf", Number.POSITIVE_INFINITY],
  ["+Infinity", Number.POSITIVE_INFINITY],
  ["-INF", Number.NEGATIVE_INFINITY],
  ["NaN", Number.NaN],
  ["9.007199254740991E15", Number.MAX_SAFE_INTEGER],
])("reads %s as Go's strconv.ParseFloat does", (text, value) => {
  expect(parseGoFloat(text)).toStrictEqual(Option.some(value));
});

test.each(["++inf", "+-inf", "-nan", "infinit", "--1", "0b11", ""])(
  "refuses %j as Go's strconv.ParseFloat does",
  (text) => {
    expect(parseGoFloat(text)).toStrictEqual(Option.none());
  },
);

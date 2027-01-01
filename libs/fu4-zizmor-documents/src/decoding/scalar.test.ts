import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { numberIn } from "./scalar.ts";

test.each([
  ["0", "0"],
  ["+1", "1"],
  ["1.", "1"],
  ["-.5e1", "-5"],
  ["00.5", "0.5"],
  ["-0x1F", "-31"],
  ["0o17", "15"],
  ["0b11", "3"],
  ["-.Inf", "-Infinity"],
  [".nan", "NaN"],
])("reads %s as the number that zizmor reads", (text, shown) => {
  expect(Option.map(numberIn(text), String)).toStrictEqual(Option.some(shown));
});

test.each(["0777", "-00", "1_000", "0X1F", "0O17", "0x", "1e", "1e400", "nan", ".", ""])(
  "takes %j as text, as zizmor does",
  (text) => {
    expect(numberIn(text)).toStrictEqual(Option.none());
  },
);

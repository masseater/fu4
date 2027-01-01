import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { soleOf } from "./sole.ts";

test("gives the item only of a list that holds exactly one", () => {
  expect(soleOf(["a"])).toStrictEqual(Option.some("a"));
  expect(soleOf([])).toStrictEqual(Option.none());
  expect(soleOf(["a", "b"])).toStrictEqual(Option.none());
});

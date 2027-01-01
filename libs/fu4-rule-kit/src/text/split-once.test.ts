import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { splitOnce } from "./index.ts";

test.each([
  ["owner/repo/path", "/", ["owner", "repo/path"]],
  ["@ref", "@", ["", "ref"]],
  ["image:", ":", ["image", ""]],
])("splits %s at the first %s", (text, separator, parts) => {
  expect(splitOnce(text, separator)).toStrictEqual(Option.some(parts));
});

test("splits nothing without the separator", () => {
  expect(splitOnce("owner", "/")).toStrictEqual(Option.none());
});

import { expect, test } from "vite-plus/test";

import { quote } from "./index.ts";

test.each([
  ["\u0007\b\f\n\r\t\v\\", String.raw`"\a\b\f\n\r\t\v\\"`],
  ["\u0001", String.raw`"\x01"`],
  ["\u007F", String.raw`"\x7f"`],
  ["\u0080", String.raw`"\u0080"`],
  ["\u00AD", String.raw`"\u00ad"`],
  ["\u202E", String.raw`"\u202e"`],
  ["\u0378", String.raw`"\u0378"`],
  ["\u3000", String.raw`"\u3000"`],
  ["\u{1D173}", String.raw`"\U0001d173"`],
  ["\u{F0000}", String.raw`"\U000f0000"`],
  ["😀", '"😀"'],
  [" ", '" "'],
])("writes %j as Go's strconv.Quote does: %s", (text, shown) => {
  expect(quote(text)).toBe(shown);
});

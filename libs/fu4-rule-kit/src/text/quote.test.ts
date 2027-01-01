import { expect, test } from "vite-plus/test";

import { quote } from "./quote.ts";

test.each([
  [0xad, String.raw`"\u00ad"`],
  [0x2_02_e, String.raw`"\u202e"`],
  [0x3_78, String.raw`"\u0378"`],
  [0x30_00, String.raw`"\u3000"`],
  [0x1_d1_73, String.raw`"\U0001d173"`],
  [0xf_00_00, String.raw`"\U000f0000"`],
  [0x1_f6_00, '"😀"'],
  [0x20, '" "'],
])("writes the character %i as Go's strconv.Quote does", (code, shown) => {
  expect(quote(String.fromCodePoint(code))).toBe(shown);
});

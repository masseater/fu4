import { Array as Arr, Option, Order, Record as Rec, String as Str, pipe } from "effect";

/** @hime5 fu4-rule-kit.text.escapes */
const ESCAPES: Readonly<Record<string, string>> = {
  "\u0007": String.raw`\a`,
  "\b": String.raw`\b`,
  "\f": String.raw`\f`,
  "\n": String.raw`\n`,
  "\r": String.raw`\r`,
  "\t": String.raw`\t`,
  "\v": String.raw`\v`,
  "\\": String.raw`\\`,
};

/** @hime5 fu4-rule-kit.text.ascii-end */
const ASCII_END = 0x80;

/** @hime5 fu4-rule-kit.text.bmp-end */
const BMP_END = 0x1_00_00;

/** @hime5 fu4-rule-kit.text.byte-digits */
const BYTE_DIGITS = 2;

/** @hime5 fu4-rule-kit.text.short-digits */
const SHORT_DIGITS = 4;

/** @hime5 fu4-rule-kit.text.long-digits */
const LONG_DIGITS = 8;

/** @hime5 fu4-rule-kit.text.hex-radix */
const HEX_RADIX = 16;

/** @hime5 fu4-rule-kit.text.code-point-start */
const CODE_POINT_START = 0;

/** @hime5 fu4-rule-kit.text.unprintable */
const UNPRINTABLE = /[\p{C}\p{Z}]/u;

/** @hime5 fu4-rule-kit.text.space */
const SPACE = " ";

/** @hime5 fu4-rule-kit.text.separator */
const SEPARATOR = ", ";

const hex = (code: number, digits: number): string =>
  Str.padStart(digits, "0")(code.toString(HEX_RADIX));

const unicodeEscape = (code: number): string => {
  if (code < ASCII_END) {
    return `\\x${hex(code, BYTE_DIGITS)}`;
  }
  if (code < BMP_END) {
    return `\\u${hex(code, SHORT_DIGITS)}`;
  }
  return `\\U${hex(code, LONG_DIGITS)}`;
};

const escapeChar =
  (delimiter: string) =>
  (character: string): string =>
    Option.getOrElse(Rec.get(ESCAPES, character), () => {
      if (character === delimiter) {
        return `\\${character}`;
      }
      if (character !== SPACE && UNPRINTABLE.test(character)) {
        return Str.codePointAt(CODE_POINT_START)(character).pipe(
          Option.getOrElse(() => CODE_POINT_START),
          unicodeEscape,
        );
      }
      return character;
    });

export const codePoints = (text: string): readonly string[] => {
  const points: string[] = [];
  for (const point of text) {
    points.push(point);
  }
  return points;
};

const escaped = (text: string, delimiter: string): string =>
  pipe(codePoints(text), Arr.map(escapeChar(delimiter)), Arr.join(""));

export const quote = (text: string): string => `"${escaped(text, '"')}"`;

export const quoteChar = (character: string): string => `'${escaped(character, "'")}'`;

export const quotes = (items: readonly string[]): string =>
  pipe(items, Arr.map(quote), Arr.join(SEPARATOR));

export const sortedQuotes = (items: readonly string[]): string =>
  quotes(Arr.sort(items, Order.String));

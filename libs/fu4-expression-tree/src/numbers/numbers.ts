import { Option, String as Str, pipe } from "effect";

/** @hime5 fu4-expression-tree.numbers.hex-base */
const HEX_BASE = 16;

/** @hime5 fu4-expression-tree.numbers.octal-base */
const OCTAL_BASE = 8;

/** @hime5 fu4-expression-tree.numbers.hex-digits */
const HEX_DIGITS = /^[0-9a-fA-F]+$/u;

/** @hime5 fu4-expression-tree.numbers.octal-digits */
const OCTAL_DIGITS = /^[0-7]+$/u;

/** @hime5 fu4-expression-tree.numbers.decimal-literal */
const DECIMAL_LITERAL = /^[+-]?(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)$/u;

/** @hime5 fu4-expression-tree.numbers.sign-bit */
const SIGNED = 0x80_00_00_00;

/** @hime5 fu4-expression-tree.numbers.wrap-span */
const WRAP = 0x1_00_00_00_00;

/** @hime5 fu4-expression-tree.numbers.max-uint32 */
const MAX = 4_294_967_295;

/** @hime5 fu4-expression-tree.numbers.infinity-pattern */
const INFINITY = /^(?<sign>[+-]?)infinity$/iu;

/** @hime5 fu4-expression-tree.numbers.prefix-width */
const PREFIX = 2;

/** @hime5 fu4-expression-tree.numbers.blank-text */
const BLANK_TEXT = 0;

const signed32 = (value: number): number => {
  if (value >= SIGNED) {
    return value - WRAP;
  }
  return value;
};

const radix = (digits: string, base: number, pattern: RegExp): number => {
  if (!pattern.test(digits)) {
    return Number.NaN;
  }
  const value = Number.parseInt(digits, base);
  if (value > MAX) {
    return Number.NaN;
  }
  return signed32(value);
};

const decimal = (text: string): Option.Option<number> =>
  pipe(
    Option.liftPredicate(text, (each) => DECIMAL_LITERAL.test(each)),
    Option.map(Number),
    Option.filter(Number.isFinite),
  );

const infinity = (text: string): number => {
  if (!INFINITY.test(text)) {
    return Number.NaN;
  }
  return Number(Str.replace(INFINITY, "$<sign>Infinity")(text));
};

const prefixed = (trimmed: string): number => {
  if (Str.startsWith("0x")(trimmed)) {
    return radix(Str.slice(PREFIX)(trimmed), HEX_BASE, HEX_DIGITS);
  }
  if (Str.startsWith("0o")(trimmed)) {
    return radix(Str.slice(PREFIX)(trimmed), OCTAL_BASE, OCTAL_DIGITS);
  }
  return infinity(trimmed);
};

export const parseNumber = (text: string): number => {
  const trimmed = Str.trim(text);
  if (Str.isEmpty(trimmed)) {
    return BLANK_TEXT;
  }
  return Option.getOrElse(decimal(trimmed), () => prefixed(trimmed));
};

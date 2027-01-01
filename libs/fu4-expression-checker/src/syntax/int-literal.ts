import { quote } from "@r_masseater/fu4-rule-kit/text";
import { Option, String as Str } from "effect";

/** @hime5 fu4-expression-checker.syntax.int32-min */
const INT32_MIN = BigInt("-2147483648");

/** @hime5 fu4-expression-checker.syntax.int32-max */
const INT32_MAX = 2_147_483_647n;

/** @hime5 fu4-expression-checker.syntax.hex */
const HEX = /^0x[\dA-Fa-f]+$/u;

/** @hime5 fu4-expression-checker.syntax.octal */
const OCTAL = /^0[0-7]+$/u;

/** @hime5 fu4-expression-checker.syntax.decimal */
const DECIMAL = /^(?:0|[1-9]\d*)$/u;

/** @hime5 fu4-expression-checker.syntax.i128-max */
const I128_MAX = 170_141_183_460_469_231_731_687_303_715_884_105_727n;

/** @hime5 fu4-expression-checker.syntax.negative-sign */
const NEGATIVE = "-";

/** @hime5 fu4-expression-checker.syntax.octal-prefix */
const OCTAL_PREFIX = "0o";

/** @hime5 fu4-expression-checker.syntax.octal-zero */
const OCTAL_ZERO = "0";

const magnitudeOf = (body: string): Option.Option<bigint> => {
  if (HEX.test(body)) {
    return Option.some(BigInt(body));
  }
  if (OCTAL.test(body)) {
    return Option.some(BigInt(`${OCTAL_PREFIX}${Str.slice(OCTAL_ZERO.length)(body)}`));
  }
  if (DECIMAL.test(body)) {
    return Option.some(BigInt(body));
  }
  return Option.none();
};

const fits = (magnitude: bigint): boolean => magnitude <= I128_MAX;

const signed = (text: string, magnitude: bigint): bigint => {
  if (Str.startsWith(NEGATIVE)(text)) {
    return -magnitude;
  }
  return magnitude;
};

const stripNegative = (text: string): string => {
  if (Str.startsWith(NEGATIVE)(text)) {
    return Str.slice(NEGATIVE.length)(text);
  }
  return text;
};

export const intLiteralError = (text: string): Option.Option<string> => {
  const body = stripNegative(text);
  const magnitude = Option.filter(magnitudeOf(body), fits);
  if (Option.isNone(magnitude)) {
    return Option.some(`strconv.ParseInt: parsing ${quote(text)}: invalid syntax`);
  }
  const value = signed(text, magnitude.value);
  if (value < INT32_MIN || value > INT32_MAX) {
    return Option.some(`strconv.ParseInt: parsing ${quote(text)}: value out of range`);
  }
  return Option.none();
};

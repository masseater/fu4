import { Number as Num, Option, Record as Rec } from "effect";

/** @hime5 fu4-expression-checker.checker.teen-start */
const TEEN_START = 11;

/** @hime5 fu4-expression-checker.checker.teen-end */
const TEEN_END = 13;

/** @hime5 fu4-expression-checker.checker.last-digit */
const LAST_DIGIT = 10;

/** @hime5 fu4-expression-checker.checker.last-two-digits */
const LAST_TWO_DIGITS = 100;

/** @hime5 fu4-expression-checker.checker.ordinal-suffixes */
const SUFFIXES: Readonly<Record<string, string>> = { 1: "st", 2: "nd", 3: "rd" };

export const ordinal = (value: number): string => {
  const teen = Num.between(value % LAST_TWO_DIGITS, { minimum: TEEN_START, maximum: TEEN_END });
  if (teen) {
    return `${String(value)}th`;
  }
  return `${String(value)}${Option.getOrElse(Rec.get(SUFFIXES, String(value % LAST_DIGIT)), () => "th")}`;
};

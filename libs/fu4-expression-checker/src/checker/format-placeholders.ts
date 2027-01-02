import { codePoints } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option } from "effect";

/** @hime5 fu4-expression-checker.checker.brace-width */
const BRACE_WIDTH = 1;

/** @hime5 fu4-expression-checker.checker.unpaired */
const UNPAIRED = 1;

/** @hime5 fu4-expression-checker.checker.following-character */
const FOLLOWING_CHARACTER = 1;

/** @hime5 fu4-expression-checker.checker.format-start */
const FORMAT_START = 0;

/** @hime5 fu4-expression-checker.checker.odd */
const ODD = 2;

/** @hime5 fu4-expression-checker.checker.digit */
const DIGIT = /^\d$/u;

/** @hime5 fu4-expression-checker.checker.placeholder-index */
const PLACEHOLDER_INDEX = /^\d+$/u;

/** @hime5 fu4-expression-checker.checker.scan */
interface Scan {
  readonly start: Option.Option<number>;
  readonly end: Option.Option<number>;
}

/** @hime5 fu4-expression-checker.checker.idle */
const IDLE: Scan = { start: Option.none(), end: Option.none() };

const opened = (char: string, index: number): Scan => {
  if (char === "{") {
    return { start: Option.some(index + BRACE_WIDTH), end: Option.none() };
  }
  return IDLE;
};

const inside = (start: number, char: string, index: number): Scan => {
  if (char === "{" && index === start) {
    return IDLE;
  }
  if (char === "}") {
    if (index === start) {
      return IDLE;
    }
    return { start: Option.some(start), end: Option.some(index) };
  }
  if (DIGIT.test(char)) {
    return { start: Option.some(start), end: Option.none() };
  }
  return opened(char, index);
};

/** @hime5 fu4-expression-checker.checker.span */
interface Span {
  readonly start: number;
  readonly end: number;
}

const placeholder = (
  chars: readonly string[],
  span: Span,
  after: number,
): Option.Option<number> => {
  const digits = Arr.join(chars.slice(span.start, span.end), "");
  if (
    (after - span.end) % ODD === UNPAIRED &&
    PLACEHOLDER_INDEX.test(digits) &&
    Number.isSafeInteger(Number(digits))
  ) {
    return Option.some(Number(digits));
  }
  return Option.none();
};

const closed = (
  chars: readonly string[],
  span: Span,
  index: number,
): Scan & { readonly found: Option.Option<number> } => ({
  ...opened(chars[index] ?? "", index),
  found: placeholder(chars, span, index),
});

const step = (
  chars: readonly string[],
  scan: Scan,
  index: number,
): Scan & { readonly found: Option.Option<number> } => {
  const char = chars[index] ?? "";
  if (Option.isNone(scan.start)) {
    return { ...opened(char, index), found: Option.none() };
  }
  if (Option.isNone(scan.end)) {
    return { ...inside(scan.start.value, char, index), found: Option.none() };
  }
  if (char === "}") {
    return { ...scan, found: Option.none() };
  }
  return closed(chars, { start: scan.start.value, end: scan.end.value }, index);
};

export const formatPlaceholders = (format: string): ReadonlySet<number> => {
  const chars = codePoints(format);
  const found = new Set<number>();
  let scan = IDLE;
  for (let index = FORMAT_START; index <= chars.length; index += FOLLOWING_CHARACTER) {
    const next = step(chars, scan, index);
    for (const value of Option.toArray(next.found)) {
      found.add(value);
    }
    scan = next;
  }
  return found;
};

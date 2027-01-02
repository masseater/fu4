import type { Position } from "@r_masseater/fu4-rule-kit/engine";
import { Option, String as Str, pipe } from "effect";

import type { Token, TokenKind } from "./ast.ts";

/** @hime5 fu4-expression-checker.syntax.cursor */
export interface Cursor extends Position {
  readonly offset: number;
}

/** @hime5 fu4-expression-checker.syntax.scan */
export interface Scan {
  readonly src: string;
  readonly start: Cursor;
}

/** @hime5 fu4-expression-checker.syntax.line-break */
const LINE_BREAK = 1;

/** @hime5 fu4-expression-checker.syntax.counted-from-one */
const COUNTED_FROM_ONE = 1;

/** @hime5 fu4-expression-checker.syntax.newline */
const NEWLINE = "\n";

/** @hime5 fu4-expression-checker.syntax.origin */
export const ORIGIN: Cursor = { offset: 0, line: COUNTED_FROM_ONE, column: COUNTED_FROM_ONE };

export const peek =
  (src: string) =>
  (at: Cursor): Option.Option<string> =>
    pipe(
      Str.codePointAt(at.offset)(src),
      Option.map((point) => String.fromCodePoint(point)),
    );

const after = (at: Cursor, char: string): Cursor => {
  if (char === NEWLINE) {
    return {
      offset: at.offset + char.length,
      line: at.line + LINE_BREAK,
      column: COUNTED_FROM_ONE,
    };
  }
  return { offset: at.offset + char.length, line: at.line, column: at.column + char.length };
};

export const advance =
  (src: string) =>
  (at: Cursor): Cursor =>
    pipe(peek(src)(at), Option.match({ onNone: () => at, onSome: (char) => after(at, char) }));

export const isChar =
  (expected: string) =>
  (char: Option.Option<string>): boolean =>
    Option.exists(char, (found) => found === expected);

const tested =
  (pattern: RegExp) =>
  (char: Option.Option<string>): boolean =>
    Option.exists(char, (found) => pattern.test(found));

export const isAlpha = tested(/^[A-Za-z]$/u);

export const isDigit = tested(/^\d$/u);

export const isHex = tested(/^[\dA-Fa-f]$/u);

export const isAlnum = tested(/^[\dA-Za-z]$/u);

export const textOf =
  (scan: Scan) =>
  (end: Cursor): string =>
    Str.slice(scan.start.offset, end.offset)(scan.src);

export const tokenAt =
  (scan: Scan) =>
  (kind: TokenKind, end: Cursor): Token => ({
    kind,
    value: textOf(scan)(end),
    ...scan.start,
  });

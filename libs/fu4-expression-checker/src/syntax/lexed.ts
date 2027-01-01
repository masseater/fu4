import { quoteChar } from "@r_masseater/fu4-rule-kit/text";
import { Option, Result } from "effect";

import { TOKEN } from "./ast.ts";
import type { ExprError, Token, TokenKind } from "./ast.ts";
import { advance, isChar, isDigit, isHex, peek, tokenAt } from "./cursor.ts";
import type { Cursor, Scan } from "./cursor.ts";

/** @hime5 fu4-expression-checker.syntax.lexed */
export interface Lexed {
  readonly token: Token;
  readonly end: Cursor;
  readonly error?: ExprError;
}

/** @hime5 fu4-expression-checker.syntax.unexpected */
export interface Unexpected {
  readonly at: Cursor;
  readonly place: string;
  readonly expected: string;
}

/** @hime5 fu4-expression-checker.syntax.punctuation */
export const PUNCT =
  "''', '}', '(', ')', '[', ']', '.', '!', '<', '>', '=', '&', '|', '*', ',', ' '";

/** @hime5 fu4-expression-checker.syntax.digits */
export const DIGITS = "'0'..'9'";

/** @hime5 fu4-expression-checker.syntax.double-quote */
const DOUBLE_QUOTE = '"';

/** @hime5 fu4-expression-checker.syntax.double-quote-note */
const DOUBLE_QUOTE_NOTE =
  ". do you mean string literals? only single quotes are available for string delimiter";

const describe = (char: Option.Option<string>): string =>
  Option.match(char, { onNone: () => "EOF", onSome: (found) => `character ${quoteChar(found)}` });

const noteOf = (char: Option.Option<string>): string => {
  if (isChar(DOUBLE_QUOTE)(char)) {
    return DOUBLE_QUOTE_NOTE;
  }
  return "";
};

export const failedAt =
  (scan: Scan) =>
  (at: Cursor, message: string): Lexed => ({
    token: tokenAt(scan)(TOKEN.end, scan.start),
    end: at,
    error: {
      message,
      offset: at.offset,
      line: at.line,
      column: at.column,
      length: advance(scan.src)(at).offset - at.offset,
    },
  });

export const unexpected =
  (scan: Scan) =>
  ({ at, place, expected }: Unexpected): Lexed => {
    const char = peek(scan.src)(at);
    return failedAt(scan)(
      at,
      `got unexpected ${describe(char)} while lexing ${place}, expecting ${expected}${noteOf(char)}`,
    );
  };

export const finished =
  (scan: Scan) =>
  (kind: TokenKind, end: Cursor): Lexed => ({ token: tokenAt(scan)(kind, end), end });

export const skipWhile =
  (test: (char: Option.Option<string>) => boolean) =>
  (src: string) =>
  (from: Cursor): Cursor => {
    let at = from;
    while (test(peek(src)(at))) {
      at = advance(src)(at);
    }
    return at;
  };

const runFrom =
  (accepts: (char: Option.Option<string>) => boolean, expected: string) =>
  (place: string) =>
  (scan: Scan) =>
  (at: Cursor): Result.Result<Cursor, Lexed> => {
    if (!accepts(peek(scan.src)(at))) {
      return Result.fail(unexpected(scan)({ at, place, expected }));
    }
    return Result.succeed(skipWhile(accepts)(scan.src)(at));
  };

export const digitsFrom = runFrom(isDigit, DIGITS);

export const hexDigitsFrom = runFrom(isHex, `${DIGITS}, 'a'..'f', 'A'..'F'`);

export const optionally =
  (char: string) =>
  (scan: Scan) =>
  (at: Cursor): Cursor => {
    if (isChar(char)(peek(scan.src)(at))) {
      return advance(scan.src)(at);
    }
    return at;
  };

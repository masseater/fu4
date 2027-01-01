import { Option, pipe } from "effect";

import { TOKEN, errorBetween } from "./ast.ts";
import type { ExprError, Token, TokenKind } from "./ast.ts";
import { ORIGIN } from "./cursor.ts";
import type { Cursor } from "./cursor.ts";
import type { Lexed } from "./lexed.ts";
import { nextToken } from "./lexer.ts";

/** @hime5 fu4-expression-checker.syntax.stream */
export interface Stream {
  readonly current: () => Token;
  readonly peek: () => TokenKind;
  readonly next: () => Token;
  readonly fail: (message: string) => void;
  readonly failed: () => boolean;
  readonly lexError: () => Option.Option<ExprError>;
  readonly parseError: () => Option.Option<ExprError>;
  readonly offset: () => number;
  readonly drain: () => readonly Token[];
}

/** @hime5 fu4-expression-checker.syntax.state */
interface State {
  cur: Lexed;
  lexError: Option.Option<ExprError>;
  parseError: Option.Option<ExprError>;
}

const firstOf = (seen: Option.Option<ExprError>, lexed: Lexed): Option.Option<ExprError> =>
  pipe(
    seen,
    Option.orElse(() => Option.fromNullishOr(lexed.error)),
  );

export const streamOf = (src: string): Stream => {
  const lex = nextToken(src);
  const first = lex(ORIGIN);
  const state: State = {
    cur: first,
    lexError: Option.fromNullishOr(first.error),
    parseError: Option.none(),
  };
  const advanceFrom = (end: Cursor): Token => {
    const previous = state.cur.token;
    state.cur = lex(end);
    state.lexError = firstOf(state.lexError, state.cur);
    return previous;
  };
  return {
    current: () => state.cur.token,
    peek: () => state.cur.token.kind,
    next: () => advanceFrom(state.cur.end),
    fail: (message): void => {
      state.parseError = pipe(
        state.parseError,
        Option.orElse(() => Option.some(errorBetween(state.cur.token, state.cur.token)(message))),
      );
    },
    failed: () => Option.isSome(state.parseError),
    lexError: () => state.lexError,
    parseError: () => state.parseError,
    offset: () => state.cur.end.offset,
    drain: (): readonly Token[] => {
      const tokens: Token[] = [];
      for (
        state.cur = lex(state.cur.end);
        state.cur.token.kind !== TOKEN.end;
        state.cur = lex(state.cur.end)
      ) {
        tokens.push(state.cur.token);
      }
      return tokens;
    },
  };
};

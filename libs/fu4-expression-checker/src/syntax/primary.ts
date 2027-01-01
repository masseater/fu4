import { quote, quotes } from "@r_masseater/fu4-rule-kit/text";
import { Option, Record as Rec, String as Str, pipe } from "effect";

import { TOKEN } from "./ast.ts";
import type { Expr, Token, TokenKind } from "./ast.ts";
import { intLiteralError } from "./int-literal.ts";
import type { Stream } from "./stream.ts";

/** @hime5 fu4-expression-checker.syntax.parse */
export type Parse = (stream: Stream) => Option.Option<Expr>;

/** @hime5 fu4-expression-checker.syntax.start-tokens */
const PRIMARY: readonly TokenKind[] = [
  TOKEN.ident,
  TOKEN.openParen,
  TOKEN.integer,
  TOKEN.float,
  TOKEN.string,
];

/** @hime5 fu4-expression-checker.syntax.escaped-quote */
const ESCAPED_QUOTE = "''";

/** @hime5 fu4-expression-checker.syntax.primary-quote */
const QUOTE = "'";

/** @hime5 fu4-expression-checker.syntax.start */
const START = 0;

const stripLeadingQuote = (value: string): string => {
  if (Str.startsWith(QUOTE)(value)) {
    return Str.slice(QUOTE.length)(value);
  }
  return value;
};

const stripQuotes = (value: string): string => {
  const withoutLeading = stripLeadingQuote(value);
  if (Str.endsWith(QUOTE)(withoutLeading)) {
    return Str.slice(START, -QUOTE.length)(withoutLeading);
  }
  return withoutLeading;
};

const describe = (stream: Stream): string => {
  if (stream.peek() === TOKEN.end) {
    return "end of input";
  }
  return `token ${quote(stream.peek())}`;
};

export const unexpected =
  (stream: Stream) =>
  (place: string, expected: readonly TokenKind[]): Option.Option<Expr> => {
    if (!stream.failed()) {
      stream.fail(
        `unexpected ${describe(stream)} while parsing ${place}. expecting ${quotes(expected)}`,
      );
    }
    return Option.none();
  };

const argEnd = (stream: Stream): Option.Option<Token> => {
  if (stream.peek() !== TOKEN.comma && stream.peek() !== TOKEN.closeParen) {
    unexpected(stream)("arguments of function call", [TOKEN.comma, TOKEN.closeParen]);
    return Option.none();
  }
  return Option.some(stream.next());
};

type Arguments = Pick<Extract<Expr, { readonly type: "call" }>, "args" | "end">;

const parseArgs =
  (parseOr: Parse) =>
  (stream: Stream): Option.Option<Arguments> => {
    const args: Expr[] = [];
    if (stream.peek() === TOKEN.closeParen) {
      return Option.some({ args, end: stream.next() });
    }
    for (;;) {
      const end = pipe(
        parseOr(stream),
        Option.flatMap((arg) => {
          args.push(arg);
          return argEnd(stream);
        }),
      );
      if (Option.isNone(end)) {
        return Option.none();
      }
      if (end.value.kind === TOKEN.closeParen) {
        return Option.some({ args, end: end.value });
      }
    }
  };

const parseIdent =
  (parseOr: Parse) =>
  (stream: Stream): Option.Option<Expr> => {
    const token = stream.next();
    if (stream.peek() === TOKEN.openParen) {
      stream.next();
      return pipe(
        parseArgs(parseOr)(stream),
        Option.map((call): Expr => ({ type: "call", callee: token.value, token, ...call })),
      );
    }
    if (token.value === "null") {
      return Option.some({ type: "null", token });
    }
    if (token.value === "true" || token.value === "false") {
      return Option.some({ type: "bool", token });
    }
    return Option.some({ type: "variable", name: Str.toLowerCase(token.value), token });
  };

const parseNested =
  (parseOr: Parse) =>
  (stream: Stream): Option.Option<Expr> => {
    stream.next();
    const nested = parseOr(stream);
    if (Option.isNone(nested)) {
      return nested;
    }
    if (stream.peek() !== TOKEN.closeParen) {
      return unexpected(stream)("closing ')' of nested expression (...)", [TOKEN.closeParen]);
    }
    stream.next();
    return nested;
  };

const parseInt = (stream: Stream): Option.Option<Expr> => {
  const text = stream.current().value;
  return Option.match(intLiteralError(text), {
    onNone: () => Option.some<Expr>({ type: "int", token: stream.next() }),
    onSome: (error) => {
      stream.fail(`parsing invalid integer literal ${quote(text)}: ${error}`);
      return Option.none();
    },
  });
};

const parseFloat = (stream: Stream): Option.Option<Expr> => {
  const text = stream.current().value;
  if (Number.isFinite(Number(text))) {
    return Option.some({ type: "float", token: stream.next() });
  }
  stream.fail(
    `parsing invalid float literal ${quote(text)}: strconv.ParseFloat: parsing ${quote(text)}: value out of range`,
  );
  return Option.none();
};

const parseString = (stream: Stream): Option.Option<Expr> => {
  const token = stream.next();
  const inner = stripQuotes(token.value);
  return Option.some({ type: "string", value: Str.replaceAll(ESCAPED_QUOTE, QUOTE)(inner), token });
};

/** @hime5 fu4-expression-checker.syntax.parsers */
const PARSERS: Readonly<Record<string, (parseOr: Parse) => Parse>> = {
  IDENT: parseIdent,
  "(": parseNested,
  INTEGER: () => parseInt,
  FLOAT: () => parseFloat,
  STRING: () => parseString,
};

export const parsePrimary =
  (parseOr: Parse) =>
  (stream: Stream): Option.Option<Expr> =>
    pipe(
      Rec.get(PARSERS, stream.peek()),
      Option.match({
        onNone: () =>
          unexpected(stream)(
            "variable access, function call, null, bool, int, float or string",
            PRIMARY,
          ),
        onSome: (parser) => parser(parseOr)(stream),
      }),
    );

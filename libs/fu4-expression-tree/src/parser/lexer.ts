import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { parseNumber } from "#/numbers/index.ts";

/** @hime5 fu4-expression-tree.parser.tok */
export type Tok =
  | "("
  | ")"
  | "["
  | "]"
  | ","
  | "."
  | "*"
  | "!"
  | "!="
  | "=="
  | ">"
  | ">="
  | "<"
  | "<="
  | "&&"
  | "||"
  | "number"
  | "string"
  | "ident"
  | "true"
  | "false"
  | "null";

/** @hime5 fu4-expression-tree.parser.token */
export interface Token {
  readonly tok: Tok;
  readonly start: number;
  readonly end: number;
  readonly value: number;
  readonly text: string;
}

/** @hime5 fu4-expression-tree.parser.parse-error */
export interface ParseError {
  readonly message: string;
}

/** @hime5 fu4-expression-tree.parser.lexed */
type Lexed = Result.Result<Token, ParseError>;

/** @hime5 fu4-expression-tree.parser.character-width */
const CHARACTER_WIDTH = 1;

/** @hime5 fu4-expression-tree.parser.quote-width */
export const QUOTE_WIDTH = 1;

/** @hime5 fu4-expression-tree.parser.escaped-quote */
const ESCAPED_QUOTE = 2;

/** @hime5 fu4-expression-tree.parser.double-token-width */
const DOUBLE_TOKEN_WIDTH = 2;

/** @hime5 fu4-expression-tree.parser.no-value */
const NO_VALUE = 0;

/** @hime5 fu4-expression-tree.parser.quote */
const QUOTE = "'";

/** @hime5 fu4-expression-tree.parser.whitespace */
const WHITESPACE = new Set([" ", "\t", "\n", "\f", "\r"]);

/** @hime5 fu4-expression-tree.parser.boundary */
const BOUNDARY = new Set(["(", ")", "[", "]", ",", ".", "!", "<", ">", "=", "&", "|"]);

/** @hime5 fu4-expression-tree.parser.one-character-tokens */
const ONE_CHARACTER_TOKENS: ReadonlyMap<string, Tok> = new Map<string, Tok>([
  ["(", "("],
  [")", ")"],
  ["[", "["],
  ["]", "]"],
  [",", ","],
  ["*", "*"],
]);

/** @hime5 fu4-expression-tree.parser.paired-operators */
const PAIRED: Readonly<Record<string, readonly [Tok, Option.Option<Tok>, string]>> = {
  "!": ["!=", Option.some("!"), ""],
  "<": ["<=", Option.some("<"), ""],
  ">": [">=", Option.some(">"), ""],
  "=": ["==", Option.none(), "expected `==`"],
  "&": ["&&", Option.none(), "expected `&&`"],
  "|": ["||", Option.none(), "expected `||`"],
};

/** @hime5 fu4-expression-tree.parser.dot-after */
const DOT_AFTER = new Set<Tok>(["ident", "]", ")", "*"]);

/** @hime5 fu4-expression-tree.parser.number-start */
const NUMBER_START = /^[.+\-0-9]$/u;

/** @hime5 fu4-expression-tree.parser.identifier */
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_-]*$/u;

/** @hime5 fu4-expression-tree.parser.keywords */
const KEYWORDS: ReadonlyMap<string, Tok> = new Map<string, Tok>([
  ["true", "true"],
  ["false", "false"],
  ["null", "null"],
]);

/** @hime5 fu4-expression-tree.parser.special-numbers */
const SPECIAL_NUMBERS: Readonly<Record<string, number>> = {
  NaN: Number.NaN,
  Infinity: Number.POSITIVE_INFINITY,
};

const charAt =
  (src: string) =>
  (index: number): string =>
    Option.getOrElse(Str.charAt(index)(src), () => "");

const isBoundary = (char: string): boolean => WHITESPACE.has(char) || BOUNDARY.has(char);

const simple = (tok: Tok, start: number, end: number): Token => ({
  tok,
  start,
  end,
  value: NO_VALUE,
  text: "",
});

const runEnd = (src: string, from: number, keep: (char: string) => boolean): number => {
  let end = from;
  while (end < src.length && keep(charAt(src)(end))) {
    end += CHARACTER_WIDTH;
  }
  return end;
};

const stringEnd = (src: string, start: number): Option.Option<number> => {
  const at = charAt(src);
  let index = start + QUOTE_WIDTH;
  while (index < src.length) {
    if (at(index) === QUOTE && at(index + CHARACTER_WIDTH) === QUOTE) {
      index += ESCAPED_QUOTE;
    } else if (at(index) === QUOTE) {
      return Option.some(index + CHARACTER_WIDTH);
    } else {
      index += CHARACTER_WIDTH;
    }
  }
  return Option.none();
};

const lexString = (src: string, start: number): Lexed =>
  stringEnd(src, start).pipe(
    Option.map((end) => simple("string", start, end)),
    Result.fromOption(() => ({ message: "unterminated string literal" })),
  );

const lexNumber = (src: string, start: number): Lexed => {
  const end = runEnd(src, start, (char) => !isBoundary(char) || char === ".");
  const value = parseNumber(Str.slice(start, end)(src));
  if (Number.isNaN(value)) {
    return Result.fail({ message: "invalid numeric literal" });
  }
  return Result.succeed({ tok: "number", start, end, value, text: "" });
};

const keywordToken = (lexeme: string, start: number, end: number): Token => {
  const keyword = Option.fromNullishOr(KEYWORDS.get(lexeme));
  if (Option.isSome(keyword)) {
    return simple(keyword.value, start, end);
  }
  const special = Option.fromNullishOr(SPECIAL_NUMBERS[lexeme]);
  if (Option.isSome(special)) {
    return { tok: "number", start, end, value: special.value, text: "" };
  }
  return { tok: "ident", start, end, value: NO_VALUE, text: lexeme };
};

const lexIdentifier = (src: string, start: number, previous: Option.Option<Tok>): Lexed => {
  const end = runEnd(src, start, (char) => !isBoundary(char));
  const lexeme = Str.slice(start, end)(src);
  if (!IDENTIFIER.test(lexeme)) {
    return Result.fail({ message: "unexpected symbol" });
  }
  if (Option.contains(previous, ".")) {
    return Result.succeed({ tok: "ident", start, end, value: NO_VALUE, text: lexeme });
  }
  return Result.succeed(keywordToken(lexeme, start, end));
};

const lexPaired = (src: string, start: number): Option.Option<Lexed> =>
  pipe(
    Option.fromNullishOr(PAIRED[charAt(src)(start)]),
    Option.map(([double, single, message]): Lexed => {
      if (charAt(src)(start + CHARACTER_WIDTH) === charAt(double)(CHARACTER_WIDTH)) {
        return Result.succeed(simple(double, start, start + DOUBLE_TOKEN_WIDTH));
      }
      return Option.match(single, {
        onNone: () => Result.fail({ message }),
        onSome: (token) => Result.succeed(simple(token, start, start + CHARACTER_WIDTH)),
      });
    }),
  );

const lexDot = (start: number, previous: Option.Option<Tok>): Option.Option<Lexed> =>
  Option.map(
    pipe(
      previous,
      Option.filter((tok) => DOT_AFTER.has(tok)),
    ),
    () => Result.succeed(simple(".", start, start + CHARACTER_WIDTH)),
  );

const lexSymbol = (
  src: string,
  start: number,
  previous: Option.Option<Tok>,
): Option.Option<Lexed> => {
  const char = charAt(src)(start);
  return pipe(
    Option.fromNullishOr(ONE_CHARACTER_TOKENS.get(char)),
    Option.map((tok) => Result.succeed(simple(tok, start, start + CHARACTER_WIDTH))),
    Option.orElse(() => lexPaired(src, start)),
    Option.orElse(() =>
      Option.map(
        Option.liftPredicate(char, (each) => each === QUOTE),
        () => lexString(src, start),
      ),
    ),
    Option.orElse(() =>
      Option.flatMap(
        Option.liftPredicate(char, (each) => each === "."),
        () => lexDot(start, previous),
      ),
    ),
  );
};

const lexOne = (src: string, start: number, previous: Option.Option<Tok>): Lexed =>
  Option.getOrElse(lexSymbol(src, start, previous), () => {
    if (NUMBER_START.test(charAt(src)(start))) {
      return lexNumber(src, start);
    }
    return lexIdentifier(src, start, previous);
  });

export const lex = (src: string): Result.Result<readonly Token[], ParseError> => {
  const tokens: Token[] = [];
  for (let start = runEnd(src, NO_VALUE, (char) => WHITESPACE.has(char)); start < src.length;) {
    const previous = Option.map(Arr.last(tokens), (token) => token.tok);
    const result = lexOne(src, start, previous);
    if (Result.isFailure(result)) {
      return Result.fail(result.failure);
    }
    tokens.push(result.success);
    start = runEnd(src, result.success.end, (char) => WHITESPACE.has(char));
  }
  return Result.succeed(tokens);
};

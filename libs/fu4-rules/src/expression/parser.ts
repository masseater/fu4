import { Array as Arr, Option, Record as Rec, Result, String as Str, pipe } from "effect";

import type { CompareOp, Expr, ExprError, LogicalOp, TokenKind } from "#/expression/ast.ts";
import { errorBetween, TOKEN } from "#/expression/ast.ts";
import { quotes } from "#/text/index.ts";

import { parsePrimary, unexpected } from "./primary.ts";
import { streamOf } from "./stream.ts";
import type { Stream } from "./stream.ts";

/** @hime5 fu4-rules.expression-parser.parsed */
export interface Parsed {
  readonly result: Result.Result<Expr, ExprError>;
  readonly offset: number;
}

/** @hime5 fu4-rules.expression-parser.level */
type Level = (stream: Stream) => Option.Option<Expr>;

const COMPARE: Readonly<Record<string, CompareOp>> = {
  [TOKEN.lt]: TOKEN.lt,
  [TOKEN.le]: TOKEN.le,
  [TOKEN.gt]: TOKEN.gt,
  [TOKEN.ge]: TOKEN.ge,
  [TOKEN.eq]: TOKEN.eq,
  [TOKEN.ne]: TOKEN.ne,
};

/** @hime5 fu4-rules.expression-parser.deref-place */
const DEREF_PLACE =
  "object property dereference like 'a.b' or array element dereference like 'a.*'";

/** @hime5 fu4-rules.expression-parser.deref-expected */
const DEREF_EXPECTED: readonly TokenKind[] = [TOKEN.ident, TOKEN.star];

const parseDeref = (stream: Stream, receiver: Expr): Option.Option<Expr> => {
  stream.next();
  const kind = stream.peek();
  if (kind === TOKEN.star) {
    return Option.some({ type: "array-deref", receiver, end: stream.next() });
  }
  if (kind === "IDENT") {
    const end = stream.next();
    return Option.some({
      type: "object-deref",
      receiver,
      property: Str.toLowerCase(end.value),
      end,
    });
  }
  return unexpected(stream)(DEREF_PLACE, DEREF_EXPECTED);
};

const parseIndex =
  (parseOr: Level) =>
  (stream: Stream, operand: Expr): Option.Option<Expr> => {
    stream.next();
    const index = parseOr(stream);
    if (Option.isNone(index)) {
      return index;
    }
    if (stream.peek() !== TOKEN.closeBracket) {
      return unexpected(stream)("closing bracket ']' for index access", [TOKEN.closeBracket]);
    }
    return Option.some({ type: "index", operand, index: index.value, end: stream.next() });
  };

const postfixStep =
  (parseOr: Level) =>
  (stream: Stream, receiver: Expr): Option.Option<Expr> => {
    if (stream.peek() === TOKEN.dot) {
      return parseDeref(stream, receiver);
    }
    return parseIndex(parseOr)(stream, receiver);
  };

const isPostfix = (stream: Stream): boolean =>
  stream.peek() === TOKEN.dot || stream.peek() === TOKEN.openBracket;

const parsePostfix =
  (parseOr: Level): Level =>
  (stream) => {
    let ret = parsePrimary(parseOr)(stream);
    while (Option.isSome(ret) && isPostfix(stream)) {
      ret = postfixStep(parseOr)(stream, ret.value);
    }
    return ret;
  };

const parsePrefix =
  (parseOr: Level): Level =>
  (stream) => {
    if (stream.peek() !== TOKEN.not) {
      return parsePostfix(parseOr)(stream);
    }
    const token = stream.next();
    return pipe(
      parsePrefix(parseOr)(stream),
      Option.map((operand): Expr => ({ type: "not", operand, token })),
    );
  };

const parseCompare =
  (parseOr: Level): Level =>
  (stream) => {
    const left = parsePrefix(parseOr)(stream);
    const op = Rec.get(COMPARE, stream.peek());
    if (Option.isNone(left) || Option.isNone(op)) {
      return left;
    }
    stream.next();
    return pipe(
      parseCompare(parseOr)(stream),
      Option.map((right): Expr => ({ type: "compare", op: op.value, left: left.value, right })),
    );
  };

const logical =
  (op: LogicalOp, operand: Level): Level =>
  (stream) => {
    const left = operand(stream);
    if (Option.isNone(left) || stream.peek() !== op) {
      return left;
    }
    stream.next();
    return pipe(
      logical(op, operand)(stream),
      Option.map((right): Expr => ({ type: "logical", op, left: left.value, right })),
    );
  };

const parseOr: Level = (stream) =>
  logical(TOKEN.or, logical(TOKEN.and, parseCompare(parseOr)))(stream);

const remaining = (stream: Stream): ExprError => {
  const first = stream.current();
  const tokens = Arr.prepend(stream.drain(), first);
  const names = pipe(
    tokens,
    Arr.map((token) => token.kind),
  );
  return errorBetween(
    first,
    Arr.lastNonEmpty(tokens),
  )(
    `parser did not reach end of input after parsing the expression. ${names.length} remaining token(s) in the input: ${quotes(names)}`,
  );
};

const outcome = (stream: Stream, root: Option.Option<Expr>): Result.Result<Expr, ExprError> => {
  const failure = pipe(stream.lexError(), Option.orElse(stream.parseError));
  if (Option.isSome(failure)) {
    return Result.fail(failure.value);
  }
  if (Option.isNone(root)) {
    const token = stream.current();
    return Result.fail(errorBetween(token, token)("unknown parse error"));
  }
  if (stream.peek() !== TOKEN.end) {
    return Result.fail(remaining(stream));
  }
  return Result.succeed(root.value);
};

export const parse = (src: string): Parsed => {
  const stream = streamOf(src);
  const result = outcome(stream, parseOr(stream));
  return { result, offset: stream.offset() };
};

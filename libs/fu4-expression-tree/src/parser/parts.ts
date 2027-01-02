import { Array as Arr, Option, Result, pipe } from "effect";

import type { Expr, Spanned } from "#/nodes/index.ts";

import { LOWEST, advanced, nested, stepOf } from "./core.ts";
import type { At, Context, Parsed, Step } from "./core.ts";
import type { Token } from "./lexer.ts";

/** @hime5 fu4-expression-tree.parser.only-part */
const ONLY_PART = 1;

const tokenSpan =
  (context: Context, exprOf: (token: Token) => Expr) =>
  (step: Step<Token>): Step<Spanned> =>
    stepOf(context.spanned(step.value.start, step.value.end, exprOf(step.value)), step.at);

const identifierOf = (token: Token): Expr => ({ type: "identifier", name: token.text });

const starOf = (): Expr => ({ type: "star" });

const parseStar = (context: Context, at: At): Option.Option<Step<Spanned>> =>
  Option.map(context.accept(at, "*"), tokenSpan(context, starOf));

const parseMember = (context: Context, at: At): Parsed<Spanned> =>
  pipe(
    context.accept(at, "ident"),
    Option.map(tokenSpan(context, identifierOf)),
    Option.orElse(() => parseStar(context, at)),
    Result.fromOption(() => ({ message: "expected an identifier or `*`" })),
  );

const parseInner = (context: Context, at: At): Parsed<Spanned> =>
  Option.match(parseStar(context, at), {
    onNone: () => nested(at, (inner) => context.expr(inner, LOWEST)),
    onSome: Result.succeed,
  });

const parseIndex = (context: Context, at: At, open: Token): Parsed<Spanned> =>
  pipe(
    parseInner(context, advanced(at)),
    Result.flatMap((inner) =>
      pipe(
        context.expect("]", "expected `]`")(inner.at),
        Result.map((close) =>
          stepOf(
            context.spanned(open.start, close.value.end, { type: "index", inner: inner.value }),
            close.at,
          ),
        ),
      ),
    ),
  );

const parsePart = (context: Context, at: At): Option.Option<Parsed<Spanned>> => {
  if (context.isAt(at, ".")) {
    return Option.some(parseMember(context, advanced(at)));
  }
  return pipe(
    context.peek(at),
    Option.filter((token) => token.tok === "["),
    Option.map((open) => parseIndex(context, at, open)),
  );
};

/** @hime5 fu4-expression-tree.parser.parts */
type Parts = Arr.NonEmptyReadonlyArray<Spanned>;

const parseParts =
  (context: Context) =>
  (at: At, parts: Parts): Parsed<Parts> =>
    Option.match(parsePart(context, at), {
      onNone: () => Result.succeed(stepOf(parts, at)),
      onSome: Result.flatMap((part) => parseParts(context)(part.at, Arr.append(parts, part.value))),
    });

const contextOf = (context: Context, head: Spanned, parts: Parts): Spanned => {
  if (parts.length === ONLY_PART && head.expr.type !== "identifier") {
    return head;
  }
  const { end } = Arr.lastNonEmpty(parts).origin;
  return context.spanned(head.origin.start, end, { type: "context", parts });
};

export const postfixOf =
  (context: Context) =>
  (head: Spanned, after: At): Parsed<Spanned> =>
    Result.map(parseParts(context)(after, [head]), (parts) =>
      stepOf(contextOf(context, head, parts.value), parts.at),
    );

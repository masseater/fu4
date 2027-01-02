import { quote, quotes } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Order, Record as Rec, Schema, pipe } from "effect";

import type { Expr } from "#/syntax/index.ts";
import { ofJson } from "#/value-types/index.ts";
import type { ExprType } from "#/value-types/index.ts";

import { formatPlaceholders } from "./format-placeholders.ts";
import { checkJson } from "./json.ts";
import { AVAILABILITY_DOCS } from "./scope.ts";
import type { Call, Scope, TypeEnv } from "./scope.ts";

/** @hime5 fu4-expression-checker.checker.builtin */
export interface Builtin extends Call {
  readonly lower: string;
  readonly ret: ExprType;
}

/** @hime5 fu4-expression-checker.checker.format-string */
const FORMAT_STRING = 1;

/** @hime5 fu4-expression-checker.checker.following-argument */
const FOLLOWING_ARGUMENT = 1;

/** @hime5 fu4-expression-checker.checker.predicate-and-result */
const PREDICATE_AND_RESULT = 2;

/** @hime5 fu4-expression-checker.checker.even-remainder */
const EVEN = 0;

const specialError = ({ special, functions }: TypeEnv, call: Builtin): Option.Option<string> =>
  pipe(
    Rec.get(special, call.lower),
    Option.filter(() => !Arr.contains(functions, call.lower)),
    Option.map(
      (allowed) =>
        `calling function ${quote(call.callee)} is not allowed here. ${quote(call.callee)} is only available in ${quotes(allowed)}. ${AVAILABILITY_DOCS}`,
    ),
  );

const checkFormat = (scope: Scope, call: Builtin, format: string): ExprType => {
  const count = call.args.length - FORMAT_STRING;
  const holders = new Set(formatPlaceholders(format));
  for (let index = 0; index < count; index += FOLLOWING_ARGUMENT) {
    if (!holders.delete(index)) {
      scope.fail(
        call.expr,
        `format string ${quote(format)} does not contain placeholder {${String(index)}}. remove argument which is unused in the format string`,
      );
    }
  }
  for (const index of Arr.sort([...holders], Order.Number)) {
    scope.fail(
      call.expr,
      `format string ${quote(format)} contains placeholder {${String(index)}} but only ${String(count)} arguments are given to format`,
    );
  }
  return call.ret;
};

const decodeJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

const parsed = (call: Builtin, text: string): ExprType =>
  Option.match(decodeJson(text), { onNone: () => call.ret, onSome: ofJson });

const checkFromJson = (scope: Scope, call: Builtin, { literal, text }: Literal): ExprType =>
  Option.match(checkJson(text), {
    onNone: () => parsed(call, text),
    onSome: (error) => {
      scope.fail(
        literal,
        `broken JSON string is passed to fromJSON() at offset ${String(error.offset)}: ${error.message}`,
      );
      return call.ret;
    },
  });

const checkCase = (scope: Scope, call: Builtin): ExprType => {
  if (call.args.length % PREDICATE_AND_RESULT === EVEN) {
    scope.fail(
      call.expr,
      `case() requires an odd number of arguments (pred/value pairs + default) but got ${String(call.args.length)}`,
    );
  }
  return call.ret;
};

/** @hime5 fu4-expression-checker.checker.literal */
interface Literal {
  readonly literal: Expr;
  readonly text: string;
}

const literalOf = (expr: Expr): Option.Option<Literal> => {
  if (expr.type === "string") {
    return Option.some({ literal: expr, text: expr.value });
  }
  return Option.none();
};

const withLiteral = (call: Builtin, then: (found: Literal) => ExprType): ExprType =>
  pipe(
    Arr.head(call.args),
    Option.flatMap(literalOf),
    Option.match({ onNone: () => call.ret, onSome: then }),
  );

export const checkBuiltin =
  (scope: Scope) =>
  (call: Builtin): ExprType => {
    for (const message of Option.toArray(specialError(scope.env, call))) {
      scope.fail(call.expr, message);
    }
    if (call.lower === "format") {
      return withLiteral(call, (found) => checkFormat(scope, call, found.text));
    }
    if (call.lower === "fromjson") {
      return withLiteral(call, (found) => checkFromJson(scope, call, found));
    }
    if (call.lower === "case") {
      return checkCase(scope, call);
    }
    return call.ret;
  };

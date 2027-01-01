import { describe } from "@r_masseater/fu4-expression-checker/types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/types";
import { soleOf } from "@r_masseater/fu4-rule-kit/sole";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { isExpressionAssigned } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Bool, NumberValue } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Array as Arr, Option, pipe } from "effect";

import type { ExprEnv, Typed } from "./env.ts";
import { checkExprsIn } from "./scan.ts";
import type { Key } from "./scan.ts";

/** @hime5 fu4-actionlint-rules.expression.evaluated-badly */
const EVALUATED_BADLY: readonly ExprType["kind"][] = ["object", "array", "null"];

export type Maybe<Value> = Value | undefined;

const checkEvaluated = (env: ExprEnv, typed: readonly Typed[]): void => {
  for (const each of typed) {
    if (Arr.contains(EVALUATED_BADLY, each.type.kind)) {
      env.fail(
        each,
        `object, array, and null values should not be evaluated in template with \${{ }} but evaluating the value of type ${describe(each.type)}`,
      );
    }
  }
};

const checkTemplate =
  (env: ExprEnv, untrusted: boolean) =>
  (text: Maybe<Text>, key: Key): readonly Typed[] =>
    pipe(
      Option.fromNullishOr(text),
      Option.flatMap(checkExprsIn(env)({ untrusted, key })),
      Option.map((typed) => {
        checkEvaluated(env, typed);
        return typed;
      }),
      Option.getOrElse((): readonly Typed[] => []),
    );

export const assignedType = (typed: readonly Typed[], value: string): Option.Option<ExprType> =>
  pipe(
    soleOf(typed),
    Option.filter(() => isExpressionAssigned(value)),
    Option.map((one) => one.type),
  );

export const checkString = (env: ExprEnv): ReturnType<typeof checkTemplate> =>
  checkTemplate(env, false);

export const checkScript = (env: ExprEnv): ReturnType<typeof checkTemplate> =>
  checkTemplate(env, true);

export const checkStrings =
  (env: ExprEnv) =>
  (texts: readonly Text[], key: Key): void => {
    for (const text of texts) {
      checkString(env)(text, key);
    }
  };

export const checkOne =
  (env: ExprEnv) =>
  (text: Maybe<Text>, what: string, key: Key): Option.Option<ExprType> => {
    const found = Option.fromNullishOr(text);
    if (Option.isNone(found)) {
      return Option.none();
    }
    const typed = checkExprsIn(env)({ untrusted: false, key })(found.value);
    if (Option.isNone(typed)) {
      return Option.none();
    }
    const one = soleOf(typed.value);
    if (Option.isNone(one)) {
      env.fail(
        found.value,
        `one \${{ }} expression should be included in ${quote(what)} value but got ${String(typed.value.length)} expressions`,
      );
    }
    return pipe(
      one,
      Option.map(({ type }) => type),
    );
  };

/** @hime5 fu4-actionlint-rules.expression.expected */
export interface Expected {
  readonly what: string;
  readonly name: ExprType["kind"];
  readonly kinds: readonly ExprType["kind"][];
}

export const expectType =
  (env: ExprEnv) =>
  (text: Text) =>
  (type: ExprType, expected: Expected): Option.Option<ExprType> => {
    if (Arr.contains(expected.kinds, type.kind)) {
      return Option.some(type);
    }
    env.fail(
      text,
      `type of expression at ${quote(expected.what)} must be ${expected.name} but found type ${describe(type)}`,
    );
    return Option.none();
  };

const expectedOf = (what: string, name: ExprType["kind"]): Expected => ({
  what,
  name,
  kinds: [name, "any"],
});

export const checkObjectType =
  (env: ExprEnv) =>
  (text: Text) =>
  (type: ExprType, what: string): Option.Option<ExprType> =>
    expectType(env)(text)(type, expectedOf(what, "object"));

const checkTyped =
  (env: ExprEnv, name: ExprType["kind"]) =>
  (text: Maybe<Text>, what: string, key: Key): Option.Option<ExprType> =>
    pipe(
      Option.all([checkOne(env)(text, what, key), Option.fromNullishOr(text)]),
      Option.flatMap(([type, found]) => expectType(env)(found)(type, expectedOf(what, name))),
    );

export const checkObjectExpr = (env: ExprEnv): ReturnType<typeof checkTyped> =>
  checkTyped(env, "object");

export const checkArrayExpr = (env: ExprEnv): ReturnType<typeof checkTyped> =>
  checkTyped(env, "array");

export const checkBool =
  (env: ExprEnv) =>
  (value: Maybe<Bool>, key: Key): void => {
    const expression = pipe(
      Option.fromNullishOr(value),
      Option.flatMap((found) => Option.fromNullishOr(found.expression)),
    );
    for (const text of Option.toArray(expression)) {
      const type = Option.filter(
        checkOne(env)(text, "bool value", key),
        (found) => found.kind !== "bool" && found.kind !== "any",
      );
      for (const found of Option.toArray(type)) {
        env.fail(text, `type of expression must be bool but found type ${describe(found)}`);
      }
    }
  };

export const checkNumber =
  (env: ExprEnv) =>
  (value: Maybe<NumberValue>, what: string, key: Key): void => {
    for (const found of Option.toArray(Option.fromNullishOr(value))) {
      checkTyped(env, "number")(found.expression, what, key);
    }
  };

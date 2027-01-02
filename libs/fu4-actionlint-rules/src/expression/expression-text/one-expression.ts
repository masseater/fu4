import { describe } from "@r_masseater/fu4-expression-checker/value-types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import { soleOf } from "@r_masseater/fu4-rule-kit/sole";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type {
  BoolOrExpression,
  NumberOrExpression,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Option, pipe } from "effect";

import { andThenSome, expecting, sound } from "./checked.ts";
import type { FoundType } from "./checked.ts";
import type { ExprEnv, Key, Maybe, Typed } from "./env.ts";
import { checkExprsIn } from "./scan.ts";

const noType = (): FoundType => sound(Option.none());

const soleType =
  (text: Text, what: string) =>
  (typed: readonly Typed[]): FoundType => {
    const one = soleOf(typed);
    return {
      value: pipe(
        one,
        Option.map(({ type }) => type),
      ),
      findings: when(Option.isNone(one), () => ({
        at: text,
        message: `one \${{ }} expression should be included in ${quote(what)} value but got ${String(typed.length)} expressions`,
      })),
    };
  };

export const checkOne =
  (env: ExprEnv) =>
  (text: Maybe<Text>, what: string, key: Key): FoundType =>
    Option.match(Option.fromNullishOr(text), {
      onNone: noType,
      onSome: (found) =>
        pipe(
          checkExprsIn(env)({ untrusted: false, key })(found),
          andThenSome(soleType(found, what)),
        ),
    });

const expectType =
  (text: Text, what: string, name: ExprType["kind"]) =>
  (type: ExprType): FoundType => {
    const expected = type.kind === name || type.kind === "any";
    return {
      value: Option.liftPredicate(type, () => expected),
      findings: when(!expected, () => ({
        at: text,
        message: `type of expression at ${quote(what)} must be ${name} but found type ${describe(type)}`,
      })),
    };
  };

export const checkObjectType = (text: Text, what: string): ReturnType<typeof expectType> =>
  expectType(text, what, "object");

const checkTyped =
  (env: ExprEnv, name: ExprType["kind"]) =>
  (text: Maybe<Text>, what: string, key: Key): FoundType =>
    Option.match(Option.fromNullishOr(text), {
      onNone: noType,
      onSome: (found) =>
        pipe(checkOne(env)(found, what, key), andThenSome(expectType(found, what, name))),
    });

export const checkObjectExpr = (env: ExprEnv): ReturnType<typeof checkTyped> =>
  checkTyped(env, "object");

export const checkArrayExpr = (env: ExprEnv): ReturnType<typeof checkTyped> =>
  checkTyped(env, "array");

const expectBool =
  (text: Text) =>
  (type: ExprType): readonly Finding[] =>
    when(type.kind !== "bool" && type.kind !== "any", () => ({
      at: text,
      message: `type of expression must be bool but found type ${describe(type)}`,
    }));

export const checkBool =
  (env: ExprEnv) =>
  (value: Maybe<BoolOrExpression>, key: Key): readonly Finding[] =>
    given(({ expression }: BoolOrExpression) =>
      given((text: Text) =>
        pipe(checkOne(env)(text, "bool value", key), expecting(expectBool(text))),
      )(expression),
    )(value);

export const checkNumber =
  (env: ExprEnv) =>
  (value: Maybe<NumberOrExpression>, what: string, key: Key): readonly Finding[] =>
    given(
      ({ expression }: NumberOrExpression) =>
        checkTyped(env, "number")(expression, what, key).findings,
    )(value);

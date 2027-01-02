import { describe } from "@r_masseater/fu4-expression-checker/value-types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import { soleOf } from "@r_masseater/fu4-rule-kit/sole";
import { isExpressionAssigned } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe } from "effect";

import { andThen, mapChecked, sound } from "./checked.ts";
import type { Checked, FoundType } from "./checked.ts";
import type { ExprEnv, Key, Maybe, Typed } from "./env.ts";
import { checkExprsIn } from "./scan.ts";

/** @hime5 fu4-actionlint-rules.expression.evaluated-badly */
const EVALUATED_BADLY: readonly ExprType["kind"][] = ["object", "array", "null"];

const checkEvaluated = (typed: readonly Typed[]): readonly Finding[] =>
  pipe(
    typed,
    Arr.filter(({ type }) => Arr.contains(EVALUATED_BADLY, type.kind)),
    Arr.map((each) => ({
      at: each,
      message: `object, array, and null values should not be evaluated in template with \${{ }} but evaluating the value of type ${describe(each.type)}`,
    })),
  );

const evaluated = (typed: readonly Typed[]): Checked<readonly Typed[]> => ({
  value: typed,
  findings: checkEvaluated(typed),
});

const checkTemplate =
  (env: ExprEnv, untrusted: boolean) =>
  (text: Maybe<Text>, key: Key): Checked<readonly Typed[]> =>
    Option.match(Option.fromNullishOr(text), {
      onNone: () => sound([]),
      onSome: (found) =>
        pipe(
          checkExprsIn(env)({ untrusted, key })(found),
          andThen(Option.match({ onNone: () => sound<readonly Typed[]>([]), onSome: evaluated })),
        ),
    });

export const assignedType = (typed: readonly Typed[], value: string): Option.Option<ExprType> =>
  pipe(
    soleOf(typed),
    Option.filter(() => isExpressionAssigned(value)),
    Option.map((one) => one.type),
  );

export const typedString = (env: ExprEnv): ReturnType<typeof checkTemplate> =>
  checkTemplate(env, false);

export const checkString =
  (env: ExprEnv) =>
  (text: Maybe<Text>, key: Key): readonly Finding[] =>
    typedString(env)(text, key).findings;

export const checkScript =
  (env: ExprEnv) =>
  (text: Maybe<Text>, key: Key): readonly Finding[] =>
    checkTemplate(env, true)(text, key).findings;

export const checkStrings =
  (env: ExprEnv) =>
  (texts: readonly Maybe<Text>[], key: Key): readonly Finding[] =>
    pipe(
      texts,
      Arr.flatMap((text) => checkString(env)(text, key)),
    );

export const assignedString =
  (env: ExprEnv) =>
  (text: Text, key: Key): FoundType =>
    pipe(
      typedString(env)(text, key),
      mapChecked((typed) => assignedType(typed, text.value)),
    );

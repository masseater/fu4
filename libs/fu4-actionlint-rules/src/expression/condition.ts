import { parse } from "@r_masseater/fu4-expression-checker/syntax";
import { BOOL, assignable, describe } from "@r_masseater/fu4-expression-checker/types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/types";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import {
  containsExpression,
  isExpressionAssigned,
} from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Array as Arr, Option, Result, pipe } from "effect";

import type { ExprEnv } from "./env.ts";
import type { Start } from "./locate.ts";
import { checkNode, report } from "./scan.ts";
import type { Key } from "./scan.ts";
import { checkString } from "./strings.ts";
import type { Maybe } from "./strings.ts";

/** @hime5 fu4-actionlint-rules.expression.close-braces */
const CLOSE = "}}";

/** @hime5 fu4-actionlint-rules.expression.condition-single-expression */
const SINGLE = 1;

/** @hime5 fu4-actionlint-rules.expression.condition-start */
const START = 0;

const embedded = (env: ExprEnv, text: Text, key: Key): Option.Option<ExprType> => {
  const typed = checkString(env)(text, key);
  return pipe(
    Arr.head(typed),
    Option.filter(() => typed.length === SINGLE && isExpressionAssigned(text.value)),
    Option.map((one) => one.type),
  );
};

const bare = (env: ExprEnv, text: Text, key: Key): Option.Option<ExprType> => {
  const start: Start = { text, offset: START };
  const parsed = parse(`${text.value}${CLOSE}`).result;
  if (Result.isFailure(parsed)) {
    report(env)(start)(parsed.failure);
    return Option.none();
  }
  return checkNode(env)({ untrusted: false, key })(parsed.success, start);
};

const conditionOf = (env: ExprEnv, text: Text, key: Key): Option.Option<ExprType> => {
  if (containsExpression(text.value)) {
    return embedded(env, text, key);
  }
  return bare(env, text, key);
};

export const checkIf =
  (env: ExprEnv) =>
  (found: Maybe<Text>, key: Key): void => {
    for (const text of Option.toArray(Option.fromNullishOr(found))) {
      const condition = conditionOf(env, text, key);
      const wrong = pipe(
        condition,
        Option.filter((type) => !assignable(BOOL)(type)),
      );
      for (const type of Option.toArray(wrong)) {
        env.fail(
          text,
          `"if" condition should be type "bool" but got type ${quote(describe(type))}`,
        );
      }
    }
  };

import {
  ANY,
  arrayOf,
  BOOL_EXPR,
  mergeAll,
  NULL,
  NUMBER_EXPR,
  strict,
  STRING_EXPR,
} from "@r_masseater/fu4-expression-checker/value-types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import { soleOf } from "@r_masseater/fu4-rule-kit/sole";
import { isExpressionAssigned } from "@r_masseater/fu4-workflow-model/expression-text";
import { parseGoFloat } from "@r_masseater/fu4-workflow-model/go-numbers";
import type { RawValue } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, flow, Option, pipe, Record as Rec, String as Str } from "effect";

import { allIn, allOf, mapChecked } from "./checked.ts";
import type { Checked } from "./checked.ts";
import type { ExprEnv } from "./env.ts";
import { checkExprsIn } from "./scan.ts";

/** @hime5 fu4-actionlint-rules.expression.strategy-key */
export const KEY = "jobs.<job_id>.strategy";

/** @hime5 fu4-actionlint-rules.expression.literals */
const LITERALS: Readonly<Record<string, ExprType>> = {
  true: BOOL_EXPR,
  false: BOOL_EXPR,
  null: NULL,
};

export const literalType = (value: string): ExprType => {
  const trimmed = Str.trim(value);
  return pipe(
    Rec.get(LITERALS, trimmed),
    Option.orElse(() => Option.as(parseGoFloat(trimmed), NUMBER_EXPR)),
    Option.getOrElse(() => STRING_EXPR),
  );
};

const stringType = (
  env: ExprEnv,
  { value, line, column }: Extract<RawValue, { readonly type: "string" }>,
): Checked<ExprType> =>
  pipe(
    checkExprsIn(env)({ untrusted: false, key: KEY })({ value, quoted: false, line, column }),
    mapChecked((typed) => {
      if (!isExpressionAssigned(value)) {
        return literalType(value);
      }
      return pipe(
        typed,
        Option.flatMap(soleOf),
        Option.map((one) => one.type),
        Option.getOrElse(() => ANY),
      );
    }),
  );

export const rawType =
  (env: ExprEnv) =>
  (value: RawValue): Checked<ExprType> => {
    if (value.type === "object") {
      return pipe(value.props, Rec.map(rawType(env)), allIn, mapChecked(strict));
    }
    if (value.type === "array") {
      return pipe(value.elems, Arr.map(rawType(env)), allOf, mapChecked(flow(mergeAll, arrayOf)));
    }
    return stringType(env, value);
  };

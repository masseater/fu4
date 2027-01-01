import {
  ANY,
  BOOL,
  NUMBER,
  STRING,
  assignable,
  describe,
} from "@r_masseater/fu4-expression-checker/types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/types";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { isExpressionAssigned } from "@r_masseater/fu4-workflow-model/expression-text";
import type { NamedText, WorkflowCall } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { CALL_INPUT_KIND } from "@r_masseater/fu4-workflow-model/reusable";
import type { CallInput, CallInputKind } from "@r_masseater/fu4-workflow-model/reusable";
import { Array as Arr, Option, Record as Rec } from "effect";

import type { ExprEnv, Typed } from "./env.ts";
import { literalType } from "./matrix-type.ts";
import { checkString } from "./strings.ts";

/** @hime5 fu4-actionlint-rules.expression.single-expression */
const SINGLE = 1;

/** @hime5 fu4-actionlint-rules.expression.call-types */
export const CALL_TYPES: Readonly<Record<CallInputKind, ExprType>> = {
  any: ANY,
  boolean: BOOL,
  number: NUMBER,
  string: STRING,
};

const givenType = (typed: readonly Typed[], value: Text): ExprType => {
  if (Arr.isReadonlyArrayEmpty(typed)) {
    return literalType(value.value);
  }
  const one = Arr.head(typed);
  if (typed.length === SINGLE && isExpressionAssigned(value.value) && Option.isSome(one)) {
    return one.value.type;
  }
  return STRING;
};

/** @hime5 fu4-actionlint-rules.expression.call */
export interface Call {
  readonly env: ExprEnv;
  readonly uses: Text;
  readonly declared: Readonly<Record<string, CallInput>>;
}

const checkInput =
  ({ env, uses }: Call, spec: CallInput) =>
  (input: NamedText, typed: readonly Typed[]): void => {
    const expected = CALL_TYPES[spec.kind];
    const given = givenType(typed, input.value);
    if (spec.kind !== CALL_INPUT_KIND.any && !assignable(expected)(given)) {
      env.fail(
        input.value,
        `input ${quote(spec.name)} is typed as ${describe(expected)} by reusable workflow ${quote(uses.value)}. ${describe(given)} value cannot be assigned`,
      );
    }
  };

export const checkCallInputs =
  (call: Call) =>
  (found: WorkflowCall): void => {
    for (const [id, input] of Rec.toEntries(found.inputs)) {
      const typed = checkString(call.env)(input.value, "jobs.<job_id>.with.<input_id>");
      for (const spec of Option.toArray(Rec.get(call.declared, id))) {
        checkInput(call, spec)(input, typed);
      }
    }
  };

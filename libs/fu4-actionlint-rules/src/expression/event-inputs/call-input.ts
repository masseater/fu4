import {
  ANY,
  assignable,
  BOOL_EXPR,
  describe,
  NUMBER_EXPR,
  STRING_EXPR,
} from "@r_masseater/fu4-expression-checker/value-types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { CALL_INPUT_KIND } from "@r_masseater/fu4-workflow-model/reusable";
import type { CallInput, CallInputKind } from "@r_masseater/fu4-workflow-model/reusable";
import { when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { CALL_INPUT_TYPE } from "@r_masseater/fu4-workflow-model/workflow-tree";
import type {
  CallEventInput,
  NamedText,
  WorkflowCall,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import type { ExprEnv, Typed } from "#/expression/expression-text/index.ts";
import { assignedType, literalType, typedString } from "#/expression/expression-text/index.ts";

/** @hime5 fu4-actionlint-rules.expression.call-types */
export const CALL_TYPES: Readonly<Record<CallInputKind, ExprType>> = {
  any: ANY,
  boolean: BOOL_EXPR,
  number: NUMBER_EXPR,
  string: STRING_EXPR,
};

export const callType = (input: CallEventInput): ExprType => {
  if (input.kind === CALL_INPUT_TYPE.invalid) {
    return ANY;
  }
  return CALL_TYPES[input.kind];
};

const givenType = (typed: readonly Typed[], value: Text): ExprType => {
  if (Arr.isReadonlyArrayEmpty(typed)) {
    return literalType(value.value);
  }
  return Option.getOrElse(assignedType(typed, value.value), () => STRING_EXPR);
};

/** @hime5 fu4-actionlint-rules.expression.call */
export interface Call {
  readonly env: ExprEnv;
  readonly uses: Text;
  readonly declared: Readonly<Record<string, CallInput>>;
}

const checkInput =
  ({ uses }: Call, { value }: NamedText, typed: readonly Typed[]): Check<CallInput> =>
  ({ kind, name }) => {
    const expected = CALL_TYPES[kind];
    const type = givenType(typed, value);
    return when(kind !== CALL_INPUT_KIND.any && !assignable(expected)(type), () => ({
      at: value,
      message: `input ${quote(name)} is typed as ${describe(expected)} by reusable workflow ${quote(uses.value)}. ${describe(type)} value cannot be assigned`,
    }));
  };

const checkGiven =
  (call: Call) =>
  ([id, input]: readonly [string, NamedText]): readonly Finding[] => {
    const { value: typed, findings } = typedString(call.env)(
      input.value,
      "jobs.<job_id>.with.<input_id>",
    );
    return [
      ...findings,
      ...pipe(
        Option.toArray(Rec.get(call.declared, id)),
        Arr.flatMap(checkInput(call, input, typed)),
      ),
    ];
  };

export const checkCallInputs =
  (call: Call): Check<WorkflowCall> =>
  ({ inputs }) =>
    pipe(Rec.toEntries(inputs), Arr.flatMap(checkGiven(call)));

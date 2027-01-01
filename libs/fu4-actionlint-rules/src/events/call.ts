import { quote } from "@r_masseater/fu4-rule-kit/text";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import { CALL_INPUT_TYPE } from "@r_masseater/fu4-workflow-model/model";
import type { CallEventInput, WorkflowCallEvent } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Predicate } from "effect";

import { floatError, isBoolean } from "./defaults.ts";

const checkType = (fail: Fail, input: CallEventInput, value: Text): void => {
  const name = quote(input.name.value);
  if (input.kind === CALL_INPUT_TYPE.number) {
    for (const error of Option.toArray(floatError(value.value))) {
      fail(
        value,
        `input of workflow_call event ${name} is typed as number but its default value ${quote(value.value)} cannot be parsed as a float number: ${error}`,
      );
    }
  }
  if (input.kind === CALL_INPUT_TYPE.boolean && !isBoolean(value.value)) {
    fail(
      value,
      `input of workflow_call event ${name} is typed as boolean. its default value must be true or false but got ${quote(value.value)}`,
    );
  }
};

const isRequired = (input: CallEventInput): boolean =>
  !Predicate.isUndefined(input.required) && input.required.value;

const checkInput = (fail: Fail, input: CallEventInput, value: Text): void => {
  if (!containsExpression(value.value)) {
    checkType(fail, input, value);
  }
  if (isRequired(input)) {
    fail(
      value,
      `input ${quote(input.name.value)} of workflow_call event has the default value ${quote(value.value)}, but it is also required. if an input is marked as required, its default value will never be used`,
    );
  }
};

export const checkCallDefaults =
  (fail: Fail) =>
  (event: WorkflowCallEvent): void => {
    for (const input of event.inputs) {
      for (const value of Option.toArray(Option.fromNullishOr(input.default))) {
        checkInput(fail, input, value);
      }
    }
  };

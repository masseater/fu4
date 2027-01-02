import { quote } from "@r_masseater/fu4-rule-kit/text";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { CALL_INPUT_TYPE } from "@r_masseater/fu4-workflow-model/workflow-tree";
import type {
  CallEventInput,
  WorkflowCallEvent,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Predicate } from "effect";

import { floatError, isBoolean } from "./defaults.ts";

const checkType = ({ name, kind }: CallEventInput, value: Text): readonly Finding[] => {
  const input = quote(name.value);
  if (kind === CALL_INPUT_TYPE.number) {
    return pipe(
      Option.toArray(floatError(value.value)),
      Arr.map((error) => ({
        at: value,
        message: `input of workflow_call event ${input} is typed as number but its default value ${quote(value.value)} cannot be parsed as a float number: ${error}`,
      })),
    );
  }
  return when(kind === CALL_INPUT_TYPE.boolean && !isBoolean(value.value), () => ({
    at: value,
    message: `input of workflow_call event ${input} is typed as boolean. its default value must be true or false but got ${quote(value.value)}`,
  }));
};

const isRequired = (input: CallEventInput): boolean =>
  !Predicate.isUndefined(input.required) && input.required.value;

const checkInput = (input: CallEventInput): readonly Finding[] =>
  given((value: Text) => [
    ...pipe(
      [value],
      Arr.filter(({ value: text }) => !containsExpression(text)),
      Arr.flatMap((literal) => checkType(input, literal)),
    ),
    ...when(isRequired(input), () => ({
      at: value,
      message: `input ${quote(input.name.value)} of workflow_call event has the default value ${quote(value.value)}, but it is also required. if an input is marked as required, its default value will never be used`,
    })),
  ])(input.default);

export const checkCallDefaults: Check<WorkflowCallEvent> = ({ inputs }) =>
  pipe(inputs, Arr.flatMap(checkInput));

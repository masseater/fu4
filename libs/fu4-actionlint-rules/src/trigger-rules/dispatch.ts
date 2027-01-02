import { quote, quotes } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { DISPATCH_INPUT_TYPE } from "@r_masseater/fu4-workflow-model/workflow-tree";
import type {
  DispatchInput,
  WorkflowDispatchEvent,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import { floatError, isBoolean } from "./defaults.ts";

/** @hime5 fu4-actionlint-rules.trigger-rules.max-inputs */
const MAX_INPUTS = 25;

const valuesOf = (options: readonly Text[]): readonly string[] =>
  pipe(
    options,
    Arr.map((option) => option.value),
  );

const checkDuplicates = (name: string, { options }: DispatchInput): readonly Finding[] =>
  pipe(
    options,
    Arr.filter((option, index) => Arr.contains(valuesOf(Arr.take(options, index)), option.value)),
    Arr.map((option) => ({
      at: option,
      message: `option ${quote(option.value)} is duplicated in options of ${quote(name)} input`,
    })),
  );

const checkChoice = (name: string, input: DispatchInput): readonly Finding[] => {
  if (Arr.isReadonlyArrayEmpty(input.options)) {
    return [
      {
        at: input.name,
        message: `input type of ${quote(name)} is "choice" but "options" is not set`,
      },
    ];
  }
  const options = valuesOf(input.options);
  return [
    ...checkDuplicates(name, input),
    ...given((value: Text) =>
      when(!Arr.contains(options, value.value), () => ({
        at: value,
        message: `default value ${quote(value.value)} of ${quote(name)} input is not included in its options ${quote(quotes(options))}`,
      })),
    )(input.default),
  ];
};

const checkDefault =
  (name: string, input: DispatchInput): Check<Text> =>
  (value) => {
    if (input.kind === DISPATCH_INPUT_TYPE.number) {
      return pipe(
        Option.toArray(floatError(value.value)),
        Arr.map((error) => ({
          at: value,
          message: `type of ${quote(input.name.value)} input is "number" but its default value ${quote(value.value)} cannot be parsed as a float number: ${error}`,
        })),
      );
    }
    return when(input.kind === DISPATCH_INPUT_TYPE.boolean && !isBoolean(value.value), () => ({
      at: value,
      message: `type of ${quote(name)} input is "boolean". its default value ${quote(value.value)} must be "true" or "false"`,
    }));
  };

const checkInput = (name: string, input: DispatchInput): readonly Finding[] => {
  if (input.kind === DISPATCH_INPUT_TYPE.choice) {
    return checkChoice(name, input);
  }
  return [
    ...when(Arr.isReadonlyArrayNonEmpty(input.options), () => ({
      at: input.name,
      message: `"options" can not be set to ${quote(name)} input because its input type is not "choice"`,
    })),
    ...given(checkDefault(name, input))(input.default),
  ];
};

export const checkDispatch: Check<WorkflowDispatchEvent> = (event) => {
  const count = Rec.size(event.inputs);
  return [
    ...pipe(
      Rec.toEntries(event.inputs),
      Arr.flatMap(([name, input]) => checkInput(name, input)),
    ),
    ...when(count > MAX_INPUTS, () => ({
      at: event,
      message: `maximum number of inputs for "workflow_dispatch" event is 25 but ${String(count)} inputs are provided. see https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#providing-inputs`,
    })),
  ];
};

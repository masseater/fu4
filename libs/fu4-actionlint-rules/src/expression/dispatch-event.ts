import { ANY, BOOL, NUMBER, strict, STRING } from "@r_masseater/fu4-expression-checker/types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/types";
import type {
  DispatchInput,
  DispatchInputType,
  WorkflowDispatchEvent,
} from "@r_masseater/fu4-workflow-model/model";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import type { Checked } from "./checked.ts";
import type { ExprEnv } from "./env.ts";
import type { EventVars } from "./event-vars.ts";
import { checkBool } from "./one-expression.ts";
import { checkStrings } from "./strings.ts";

/** @hime5 fu4-actionlint-rules.expression.dispatch-types */
const DISPATCH_TYPES: Readonly<Record<DispatchInputType, ExprType>> = {
  boolean: BOOL,
  number: NUMBER,
  string: STRING,
  choice: STRING,
  environment: STRING,
  none: ANY,
};

const checkDispatchInput =
  (env: ExprEnv): Check<DispatchInput> =>
  (input) => [
    ...checkStrings(env)([input.description, input.default], ""),
    ...checkBool(env)(input.required, ""),
    ...checkStrings(env)(input.options, ""),
  ];

export const checkDispatchEvent = (
  env: ExprEnv,
  { inputs }: WorkflowDispatchEvent,
  current: EventVars,
): Checked<EventVars> => {
  const dispatchProps = pipe(
    inputs,
    Rec.map((input) => DISPATCH_TYPES[input.kind]),
  );
  return {
    value: { ...current, dispatchInputs: Option.some(strict(dispatchProps)) },
    findings: pipe(Rec.values(inputs), Arr.flatMap(checkDispatchInput(env))),
  };
};

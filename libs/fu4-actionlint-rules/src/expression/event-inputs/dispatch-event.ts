import {
  ANY,
  BOOL_EXPR,
  NUMBER_EXPR,
  strict,
  STRING_EXPR,
} from "@r_masseater/fu4-expression-checker/value-types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import type {
  DispatchInput,
  DispatchInputType,
  WorkflowDispatchEvent,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import type { Checked, ExprEnv } from "#/expression/expression-text/index.ts";
import { checkBool, checkStrings } from "#/expression/expression-text/index.ts";

import type { EventVars } from "./event-vars.ts";

/** @hime5 fu4-actionlint-rules.expression.dispatch-types */
const DISPATCH_TYPES: Readonly<Record<DispatchInputType, ExprType>> = {
  boolean: BOOL_EXPR,
  number: NUMBER_EXPR,
  string: STRING_EXPR,
  choice: STRING_EXPR,
  environment: STRING_EXPR,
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

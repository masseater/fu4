import type { ObjectType } from "@r_masseater/fu4-expression-checker/value-types";
import type { Step } from "@r_masseater/fu4-workflow-model/workflow-tree";
import type { Option } from "effect";

import type { Checked } from "#/expression/expression-text/index.ts";
import { checkIf, checkString } from "#/expression/expression-text/index.ts";

import { checkExec } from "./step-exec.ts";
import type { StepScope } from "./step-exec.ts";
import { checkId, recordStep } from "./step-outputs.ts";
import { checkStepRuntime } from "./step-runtime.ts";

export const checkStep =
  (scope: StepScope) =>
  (step: Step, steps: Option.Option<ObjectType>): Checked<Option.Option<ObjectType>> => {
    const { env, keys } = scope;
    return {
      value: recordStep(env, step)(steps),
      findings: [
        ...checkString(env)(step.name, keys.name),
        ...checkIf(env)(step.condition, keys.condition),
        ...checkExec(scope, step),
        ...checkStepRuntime(scope, step),
        ...checkId(env)(step.id),
      ],
    };
  };

import type { ObjectType } from "@r_masseater/fu4-expression-checker/types";
import type { Step } from "@r_masseater/fu4-workflow-model/model";
import type { Option } from "effect";

import { checkIf } from "./condition.ts";
import { checkEnv } from "./sections.ts";
import { checkExec } from "./step-exec.ts";
import type { StepScope } from "./step-exec.ts";
import { recordStep } from "./step-outputs.ts";
import { checkBool, checkNumber, checkString } from "./strings.ts";

const checkStepRuntime = ({ env, keys }: StepScope, step: Step): void => {
  checkEnv(env)(step.env, keys.env);
  checkBool(env)(step.continueOnError, keys.continueOnError);
  checkNumber(env)(step.timeoutMinutes, "float number value", keys.timeoutMinutes);
};

export const checkStep =
  (scope: StepScope) =>
  (step: Step, steps: Option.Option<ObjectType>): Option.Option<ObjectType> => {
    const { env, keys } = scope;
    checkString(env)(step.name, keys.name);
    checkIf(env)(step.condition, keys.condition);
    const uses = checkExec(scope, step);
    checkStepRuntime(scope, step);
    return recordStep(env)(step, uses)(steps);
  };

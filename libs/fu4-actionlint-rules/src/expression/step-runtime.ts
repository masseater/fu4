import type { Step } from "@r_masseater/fu4-workflow-model/model";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";

import { checkBool, checkNumber } from "./one-expression.ts";
import { checkEnv } from "./sections.ts";
import type { StepScope } from "./step-exec.ts";

export const checkStepRuntime = ({ env, keys }: StepScope, step: Step): readonly Finding[] => [
  ...checkEnv(env)(step.env, keys.env),
  ...checkBool(env)(step.continueOnError, keys.continueOnError),
  ...checkNumber(env)(step.timeoutMinutes, "float number value", keys.timeoutMinutes),
];

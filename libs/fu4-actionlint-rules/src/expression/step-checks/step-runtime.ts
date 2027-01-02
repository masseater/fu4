import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { Step } from "@r_masseater/fu4-workflow-model/workflow-tree";

import { checkBool, checkEnv, checkNumber } from "#/expression/expression-text/index.ts";

import type { StepScope } from "./step-exec.ts";

export const checkStepRuntime = ({ env, keys }: StepScope, step: Step): readonly Finding[] => [
  ...checkEnv(env)(step.env, keys.env),
  ...checkBool(env)(step.continueOnError, keys.continueOnError),
  ...checkNumber(env)(step.timeoutMinutes, "float number value", keys.timeoutMinutes),
];

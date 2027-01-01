import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import type { StepVisitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Option } from "effect";

import { checkOutputs, compositeVars } from "./composite.ts";
import { jobVars } from "./job-vars.ts";
import { checkJobPost, checkJobPre } from "./job.ts";
import { jobInfos } from "./outputs.ts";
import type { JobInfo } from "./outputs.ts";
import { scopeOf } from "./scope.ts";
import type { Target } from "./scope.ts";
import { checkStep } from "./step.ts";
import { callOutputsJobs, checkCallOutputs, checkWorkflow } from "./workflow.ts";

/** @hime5 fu4-actionlint-rules.expression.empty-vars */
const EMPTY_VARS: ContextTypes = {
  matrix: Option.none(),
  steps: Option.none(),
  needs: Option.none(),
  secrets: Option.none(),
  inputs: Option.none(),
  dispatchInputs: Option.none(),
  jobs: Option.none(),
};

/** @hime5 fu4-actionlint-rules.expression.job-reset */
const JOB_RESET = { matrix: Option.none(), steps: Option.none(), needs: Option.none() } as const;

export const expressionVisitor = (target: Target): StepVisitor => {
  let vars = EMPTY_VARS;
  let infos: Readonly<Record<string, JobInfo>> = {};
  const scope = scopeOf(target, () => vars);
  const { env } = scope;
  return {
    workflowPre: (workflow): void => {
      vars = { ...EMPTY_VARS, ...checkWorkflow(env)(workflow) };
      infos = jobInfos(workflow);
    },
    jobPre: (job): void => {
      vars = { ...vars, ...jobVars(env)(job, infos) };
      checkJobPre(env)(job);
    },
    step: (step): void => {
      vars = { ...vars, steps: checkStep(scope)(step, vars.steps) };
    },
    jobPost: (job): void => {
      checkJobPost(env)(job);
      vars = { ...vars, ...JOB_RESET };
    },
    workflowPost: (workflow): void => {
      const jobs = callOutputsJobs(workflow);
      if (Option.isSome(jobs)) {
        vars = { ...vars, jobs };
        checkCallOutputs(env)(workflow);
      }
    },
    compositePre: (composite): void => {
      vars = { ...EMPTY_VARS, ...compositeVars(composite) };
    },
    compositePost: checkOutputs(env),
  };
};

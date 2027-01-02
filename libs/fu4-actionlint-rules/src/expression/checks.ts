import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import type { Checks, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Option } from "effect";

import { checkOutputs, compositeVars } from "./composite.ts";
import { jobVars } from "./job-vars.ts";
import { checkJobPost, checkJobPre } from "./job.ts";
import { callOutputsJobs, jobInfos } from "./outputs.ts";
import type { JobInfo } from "./outputs.ts";
import { scopeOf } from "./scope.ts";
import type { Target } from "./scope.ts";
import { checkStep } from "./step-checks/index.ts";
import { checkCallOutputs, checkWorkflow } from "./workflow.ts";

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

export const expressionChecks = (target: Target): Checks => {
  let vars = EMPTY_VARS;
  let infos: Readonly<Record<string, JobInfo>> = {};
  const scope = scopeOf(target, () => vars);
  const { env } = scope;
  return {
    workflowPre: (workflow): readonly Finding[] => {
      const { value, findings } = checkWorkflow(env)(workflow);
      vars = { ...EMPTY_VARS, ...value };
      infos = jobInfos(workflow);
      return findings;
    },
    jobPre: (job): readonly Finding[] => {
      const { value, findings } = jobVars(env)(job, infos);
      vars = { ...vars, ...value };
      return [...findings, ...checkJobPre(env)(job)];
    },
    step: (step): readonly Finding[] => {
      const { value: steps, findings } = checkStep(scope)(step, vars.steps);
      vars = { ...vars, steps };
      return findings;
    },
    jobPost: (job): readonly Finding[] => {
      const findings = checkJobPost(env)(job);
      vars = { ...vars, ...JOB_RESET };
      return findings;
    },
    workflowPost: (workflow) =>
      Option.match(callOutputsJobs(workflow), {
        onNone: () => [],
        onSome: (jobs) => {
          vars = { ...vars, jobs: Option.some(jobs) };
          return checkCallOutputs(env)(workflow);
        },
      }),
    compositePre: (composite): readonly Finding[] => {
      vars = { ...EMPTY_VARS, ...compositeVars(composite) };
      return [];
    },
    compositePost: checkOutputs(env),
  };
};

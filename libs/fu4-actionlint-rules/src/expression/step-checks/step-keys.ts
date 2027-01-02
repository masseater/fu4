import type { Key } from "#/expression/expression-text/index.ts";

/** @hime5 fu4-actionlint-rules.expression.step-keys */
export interface StepKeys {
  readonly name: Key;
  readonly condition: Key;
  readonly run: Key;
  readonly shell: Key;
  readonly workingDirectory: Key;
  readonly with: Key;
  readonly env: Key;
  readonly continueOnError: Key;
  readonly timeoutMinutes: Key;
}

/** @hime5 fu4-actionlint-rules.expression.job-step */
export const JOB_STEP: StepKeys = {
  name: "jobs.<job_id>.steps.name",
  condition: "jobs.<job_id>.steps.if",
  run: "jobs.<job_id>.steps.run",
  shell: "",
  workingDirectory: "jobs.<job_id>.steps.working-directory",
  with: "jobs.<job_id>.steps.with",
  env: "jobs.<job_id>.steps.env",
  continueOnError: "jobs.<job_id>.steps.continue-on-error",
  timeoutMinutes: "jobs.<job_id>.steps.timeout-minutes",
};

/** @hime5 fu4-actionlint-rules.expression.composite-step */
export const COMPOSITE_STEP: StepKeys = {
  name: "runs.steps.name",
  condition: "runs.steps.if",
  run: "runs.steps.run",
  shell: "runs.steps.shell",
  workingDirectory: "runs.steps.working-directory",
  with: "runs.steps.with",
  env: "runs.steps.env",
  continueOnError: "runs.steps.continue-on-error",
  timeoutMinutes: "",
};

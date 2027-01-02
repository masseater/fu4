import keys from "@r_masseater/fu4-github-data/github/keys.json" with { type: "json" };

/** @hime5 fu4-workflow-model.decoding.section */
export type Section =
  | "workflow"
  | "job"
  | "runStep"
  | "actionStep"
  | "waitStep"
  | "waitAllStep"
  | "cancelStep"
  | "parallelStep"
  | "container"
  | "services"
  | "credentials"
  | "concurrency"
  | "environment"
  | "defaults"
  | "defaultsRun"
  | "runsOn"
  | "snapshot"
  | "strategy"
  | "schedule"
  | "dispatch"
  | "dispatchInput"
  | "webhook"
  | "repositoryDispatch"
  | "imageVersion"
  | "call"
  | "callInput"
  | "callSecret"
  | "callOutput"
  | "compositeRunStep"
  | "compositeActionStep";

/** @hime5 fu4-workflow-model.decoding.sections */
export const KEYS: Readonly<Record<Section, readonly string[]>> = keys;

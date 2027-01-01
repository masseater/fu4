import type { PopularInput } from "@r_masseater/fu4-github-data/generate-data";
import { Option } from "effect";

/** @hime5 fu4-workflow-model.action.runs-kind-by-name */
export const RUNS_KIND = {
  composite: "composite",
  docker: "docker",
  javascript: "javascript",
} as const;

/** @hime5 fu4-workflow-model.action.action-input */
export type ActionInput = PopularInput;

/** @hime5 fu4-workflow-model.action.action-runs */
export interface ActionRuns {
  readonly using: string;
  readonly main: string;
  readonly pre: string;
  readonly preIf: string;
  readonly post: string;
  readonly postIf: string;
  readonly steps: Option.Option<number>;
  readonly image: string;
  readonly preEntrypoint: string;
  readonly entrypoint: string;
  readonly postEntrypoint: string;
  readonly args: boolean;
  readonly env: boolean;
}

/** @hime5 fu4-workflow-model.action.branding */
export interface Branding {
  readonly icon: string;
  readonly color: string;
}

/** @hime5 fu4-workflow-model.action.action-metadata */
export interface ActionMetadata {
  readonly name: string;
  readonly description: string;
  readonly inputs: Readonly<Record<string, ActionInput>>;
  readonly outputs: Readonly<Record<string, string>>;
  readonly skipInputs: boolean;
  readonly skipOutputs: boolean;
  readonly runs: ActionRuns;
  readonly branding: Branding;
}

/** @hime5 fu4-workflow-model.action.empty-runs */
export const EMPTY_RUNS: ActionRuns = {
  using: "",
  main: "",
  pre: "",
  preIf: "",
  post: "",
  postIf: "",
  steps: Option.none(),
  image: "",
  preEntrypoint: "",
  entrypoint: "",
  postEntrypoint: "",
  args: false,
  env: false,
};

/** @hime5 fu4-workflow-model.action.empty-action */
export const EMPTY_ACTION: ActionMetadata = {
  name: "",
  description: "",
  inputs: {},
  outputs: {},
  skipInputs: false,
  skipOutputs: false,
  runs: EMPTY_RUNS,
  branding: { icon: "", color: "" },
};

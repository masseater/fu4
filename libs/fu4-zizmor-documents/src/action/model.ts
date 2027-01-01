import type { EnvValue } from "#/env/index.ts";
import type { StepHead } from "#/field-decoding/index.ts";
import type { LoE } from "#/literal-or-expression/index.ts";
import type { DockerUses, Uses } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-documents.action.action-step-body */
export type ActionStepBody =
  | {
      readonly type: "uses";
      readonly uses: Uses;
      readonly with: LoE<ReadonlyMap<string, EnvValue>>;
    }
  | {
      readonly type: "run";
      readonly run: string;
      readonly shell: LoE<string>;
    };

/** @hime5 fu4-zizmor-documents.action.action-step-model */
export interface ActionStepModel extends StepHead {
  readonly env: LoE<ReadonlyMap<string, EnvValue>>;
  readonly body: ActionStepBody;
}

/** @hime5 fu4-zizmor-documents.action.docker-image */
export type DockerImage =
  | { readonly type: "dockerfile" }
  | { readonly type: "image"; readonly image: LoE<DockerUses> };

/** @hime5 fu4-zizmor-documents.action.runs */
export type Runs =
  | { readonly type: "javascript" }
  | { readonly type: "composite"; readonly steps: readonly ActionStepModel[] }
  | { readonly type: "docker"; readonly image: DockerImage };

/** @hime5 fu4-zizmor-documents.action.action-model */
export interface ActionModel {
  readonly runs: Runs;
}

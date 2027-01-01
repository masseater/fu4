import type { Source } from "@r_masseater/fu4-rule-kit/engine";
import type { Document } from "@r_masseater/fu4-rule-kit/yamlpath";
import type { Option } from "effect";

import type { ActionModel } from "#/action/index.ts";
import type { DependabotModel } from "#/dependabot/index.ts";
import type { PreCommitConfigModel, PreCommitHooksModel } from "#/pre-commit/index.ts";
import type {
  NormalJobModel,
  ReusableJobModel,
  StepModel,
  WorkflowModel,
} from "#/workflow/index.ts";

/** @hime5 fu4-zizmor-documents.input.input-base */
export interface InputBase {
  readonly filename: string;
  readonly path: string;
  readonly source: Source;
  readonly document: Document;
}

/** @hime5 fu4-zizmor-documents.input.workflow-input */
export interface WorkflowInput extends InputBase {
  readonly kind: "workflow";
  readonly model: WorkflowModel;
}

/** @hime5 fu4-zizmor-documents.input.action-input */
export interface ActionInput extends InputBase {
  readonly kind: "action";
  readonly model: ActionModel;
}

/** @hime5 fu4-zizmor-documents.input.dependabot-input */
export interface DependabotInput extends InputBase {
  readonly kind: "dependabot";
  readonly model: DependabotModel;
}

/** @hime5 fu4-zizmor-documents.input.pre-commit-config-input */
export interface PreCommitConfigInput extends InputBase {
  readonly kind: "pre-commit-config";
  readonly model: PreCommitConfigModel;
}

/** @hime5 fu4-zizmor-documents.input.pre-commit-hooks-input */
export interface PreCommitHooksInput extends InputBase {
  readonly kind: "pre-commit-hooks";
  readonly model: PreCommitHooksModel;
}

/** @hime5 fu4-zizmor-documents.input.audit-input */
export type AuditInput =
  | WorkflowInput
  | ActionInput
  | DependabotInput
  | PreCommitConfigInput
  | PreCommitHooksInput;

/** @hime5 fu4-zizmor-documents.input.normal-job */
export interface NormalJob {
  readonly id: string;
  readonly model: NormalJobModel;
  readonly workflow: WorkflowInput;
}

/** @hime5 fu4-zizmor-documents.input.reusable-job */
export interface ReusableJob {
  readonly id: string;
  readonly model: ReusableJobModel;
  readonly workflow: WorkflowInput;
}

/** @hime5 fu4-zizmor-documents.input.job */
export type Job =
  | { readonly type: "normal"; readonly job: NormalJob }
  | { readonly type: "reusable"; readonly job: ReusableJob };

/** @hime5 fu4-zizmor-documents.input.step */
export interface Step {
  readonly index: number;
  readonly parallelIndex: Option.Option<number>;
  readonly model: StepModel;
  readonly job: NormalJob;
}

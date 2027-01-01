import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { DISPATCH_INPUT_TYPE } from "@r_masseater/fu4-workflow-model/model";
import type { CacheMode, CallValueType } from "@r_masseater/fu4-workflow-model/model";
import type { Option } from "effect";

import type { EnvValue } from "#/env/index.ts";
import type { StepHead } from "#/field-decoding/index.ts";
import type { If, LoE } from "#/literal-or-expression/index.ts";
import type { DockerUses, Uses } from "#/uses/index.ts";

export const DISPATCH_INPUT_TYPES = [
  DISPATCH_INPUT_TYPE.boolean,
  DISPATCH_INPUT_TYPE.choice,
  DISPATCH_INPUT_TYPE.environment,
  DISPATCH_INPUT_TYPE.number,
  DISPATCH_INPUT_TYPE.string,
] as const;

export type DispatchInputType = (typeof DISPATCH_INPUT_TYPES)[number];

/** @hime5 fu4-zizmor-documents.workflow.workflow-call-event */
export interface WorkflowCallEvent {
  readonly inputs: ReadonlyMap<string, CallValueType>;
  readonly outputs: ReadonlyMap<string, string>;
  readonly secrets: readonly string[];
}

/** @hime5 fu4-zizmor-documents.workflow.workflow-dispatch-event */
export interface WorkflowDispatchEvent {
  readonly inputs: ReadonlyMap<string, DispatchInputType>;
}

/** @hime5 fu4-zizmor-documents.workflow.event-body */
export type EventBody =
  | { readonly type: "default" }
  | { readonly type: "body"; readonly node: YamlNode; readonly types: readonly string[] };

/** @hime5 fu4-zizmor-documents.workflow.trigger-syntax */
export type TriggerSyntax =
  | { readonly type: "scalar" }
  | { readonly type: "sequence"; readonly events: readonly string[] }
  | { readonly type: "mapping" };

/** @hime5 fu4-zizmor-documents.workflow.trigger */
export interface Trigger {
  readonly events: ReadonlyMap<string, EventBody>;
  readonly syntax: TriggerSyntax;
  readonly workflowCall: Option.Option<WorkflowCallEvent>;
  readonly workflowDispatch: Option.Option<WorkflowDispatchEvent>;
}

/** @hime5 fu4-zizmor-documents.workflow.run-defaults */
export interface RunDefaults {
  readonly shell: Option.Option<LoE<string>>;
  readonly workingDirectory: Option.Option<string>;
}

/** @hime5 fu4-zizmor-documents.workflow.defaults */
export interface Defaults {
  readonly run: Option.Option<RunDefaults>;
}

/** @hime5 fu4-zizmor-documents.workflow.concurrency */
export type Concurrency =
  | { readonly type: "bare"; readonly group: string }
  | { readonly type: "rich"; readonly group: string; readonly cancelInProgress: LoE<boolean> };

/** @hime5 fu4-zizmor-documents.workflow.runs-on */
export type RunsOn =
  | { readonly type: "target"; readonly labels: readonly string[] }
  | {
      readonly type: "group";
      readonly group: Option.Option<string>;
      readonly labels: readonly string[];
    };

/** @hime5 fu4-zizmor-documents.workflow.deployment-environment */
export type DeploymentEnvironment =
  | { readonly type: "name"; readonly name: string }
  | { readonly type: "name-url"; readonly name: string; readonly url: Option.Option<string> };

/** @hime5 fu4-zizmor-documents.workflow.shared-step-fields */
export interface SharedStepFields extends StepHead {
  readonly env: LoE<ReadonlyMap<string, EnvValue>>;
}

/** @hime5 fu4-zizmor-documents.workflow.step-body */
export type StepBody =
  | {
      readonly type: "uses";
      readonly uses: Uses;
      readonly with: LoE<ReadonlyMap<string, EnvValue>>;
    }
  | {
      readonly type: "run";
      readonly run: string;
      readonly workingDirectory: Option.Option<string>;
      readonly shell: Option.Option<LoE<string>>;
    };

/** @hime5 fu4-zizmor-documents.workflow.step-model */
export interface StepModel extends SharedStepFields {
  readonly body: StepBody;
}

/** @hime5 fu4-zizmor-documents.workflow.raw-step */
export type RawStep =
  | { readonly type: "step"; readonly step: StepModel }
  | { readonly type: "parallel"; readonly steps: readonly StepModel[] }
  | { readonly type: "control" };

/** @hime5 fu4-zizmor-documents.workflow.matrix-value */
export type MatrixValue =
  | { readonly kind: "null" }
  | { readonly kind: "scalar"; readonly text: string }
  | { readonly kind: "array"; readonly items: readonly MatrixValue[] }
  | { readonly kind: "object"; readonly entries: readonly (readonly [string, MatrixValue])[] };

/** @hime5 fu4-zizmor-documents.workflow.matrix-row */
export type MatrixRow = readonly (readonly [string, MatrixValue])[];

/** @hime5 fu4-zizmor-documents.workflow.matrix */
export interface Matrix {
  readonly include: LoE<readonly MatrixRow[]>;
  readonly exclude: LoE<readonly MatrixRow[]>;
  readonly dimensions: LoE<readonly (readonly [string, LoE<readonly MatrixValue[]>])[]>;
}

/** @hime5 fu4-zizmor-documents.workflow.strategy */
export interface Strategy {
  readonly matrix: Option.Option<LoE<Matrix>>;
}

/** @hime5 fu4-zizmor-documents.workflow.docker-credentials */
export interface DockerCredentials {
  readonly username: Option.Option<string>;
  readonly password: Option.Option<string>;
}

/** @hime5 fu4-zizmor-documents.workflow.container */
export type Container =
  | { readonly type: "name"; readonly image: LoE<DockerUses> }
  | {
      readonly type: "container";
      readonly image: LoE<DockerUses>;
      readonly credentials: Option.Option<DockerCredentials>;
      readonly env: LoE<ReadonlyMap<string, EnvValue>>;
    };

/** @hime5 fu4-zizmor-documents.workflow.base-permission */
export type BasePermission = "default" | "read-all" | "write-all";

export type Permission = Exclude<CacheMode, "write-only">;

/** @hime5 fu4-zizmor-documents.workflow.permissions */
export type Permissions =
  | { readonly type: "base"; readonly base: BasePermission }
  | { readonly type: "explicit"; readonly permissions: ReadonlyMap<string, Permission> };

/** @hime5 fu4-zizmor-documents.workflow.normal-job-model */
export interface NormalJobModel {
  readonly type: "normal";
  readonly name: Option.Option<string>;
  readonly cacheMode: Option.Option<CacheMode>;
  readonly permissions: Permissions;
  readonly needs: readonly string[];
  readonly if: Option.Option<If>;
  readonly runsOn: LoE<RunsOn>;
  readonly environment: Option.Option<DeploymentEnvironment>;
  readonly concurrency: Option.Option<Concurrency>;
  readonly env: LoE<ReadonlyMap<string, EnvValue>>;
  readonly defaults: Option.Option<Defaults>;
  readonly steps: readonly RawStep[];
  readonly strategy: Option.Option<Strategy>;
  readonly container: Option.Option<Container>;
  readonly services: LoE<readonly (readonly [string, Container])[]>;
}

/** @hime5 fu4-zizmor-documents.workflow.secrets */
export type Secrets =
  | { readonly type: "inherit" }
  | { readonly type: "env"; readonly env: ReadonlyMap<string, EnvValue> };

/** @hime5 fu4-zizmor-documents.workflow.reusable-job-model */
export interface ReusableJobModel {
  readonly type: "reusable";
  readonly name: Option.Option<string>;
  readonly cacheMode: Option.Option<CacheMode>;
  readonly permissions: Permissions;
  readonly needs: readonly string[];
  readonly if: Option.Option<If>;
  readonly uses: Uses;
  readonly with: LoE<ReadonlyMap<string, EnvValue>>;
  readonly secrets: Option.Option<Secrets>;
}

/** @hime5 fu4-zizmor-documents.workflow.job-model */
export type JobModel = NormalJobModel | ReusableJobModel;

/** @hime5 fu4-zizmor-documents.workflow.workflow-model */
export interface WorkflowModel {
  readonly name: Option.Option<string>;
  readonly runName: Option.Option<string>;
  readonly on: Trigger;
  readonly cacheMode: Option.Option<CacheMode>;
  readonly permissions: Permissions;
  readonly env: LoE<ReadonlyMap<string, EnvValue>>;
  readonly defaults: Option.Option<Defaults>;
  readonly concurrency: Option.Option<Concurrency>;
  readonly jobs: readonly (readonly [string, JobModel])[];
}

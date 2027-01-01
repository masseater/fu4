import type { Position } from "@r_masseater/fu4-rule-kit/engine";
import { Struct } from "effect";

import type { Text } from "#/places/index.ts";

/** @hime5 fu4-workflow-model.model.bool */
export interface Bool extends Position {
  readonly value: boolean;
  readonly expression?: Text;
}

/** @hime5 fu4-workflow-model.model.number-value */
export interface NumberValue {
  readonly value: number;
  readonly expression?: Text;
}

/** @hime5 fu4-workflow-model.model.event-filter */
export interface EventFilter {
  readonly name: Text;
  readonly values: readonly Text[];
}

/** @hime5 fu4-workflow-model.model.webhook-event */
export interface WebhookEvent extends Position {
  readonly type: "webhook";
  readonly hook: Text;
  readonly types: readonly Text[];
  readonly branches?: EventFilter;
  readonly branchesIgnore?: EventFilter;
  readonly tags?: EventFilter;
  readonly tagsIgnore?: EventFilter;
  readonly paths?: EventFilter;
  readonly pathsIgnore?: EventFilter;
  readonly workflows: readonly Text[];
}

/** @hime5 fu4-workflow-model.model.schedule-entry */
export interface ScheduleEntry {
  readonly cron: Text;
  readonly timezone?: Text;
}

/** @hime5 fu4-workflow-model.model.schedule-event */
export interface ScheduleEvent {
  readonly type: "schedule";
  readonly schedules: readonly ScheduleEntry[];
}

/** @hime5 fu4-workflow-model.model.dispatch-input-type-by-name */
export const DISPATCH_INPUT_TYPE = {
  none: "none",
  string: "string",
  number: "number",
  boolean: "boolean",
  choice: "choice",
  environment: "environment",
} as const;

export type DispatchInputType = (typeof DISPATCH_INPUT_TYPE)[keyof typeof DISPATCH_INPUT_TYPE];

export type CallValueType = Exclude<DispatchInputType, "none" | "choice" | "environment">;

/** @hime5 fu4-workflow-model.model.trigger-parameter */
export interface TriggerParameter {
  readonly name: Text;
  readonly description?: Text;
  readonly required?: Bool;
}

/** @hime5 fu4-workflow-model.model.dispatch-input */
export interface DispatchInput extends TriggerParameter {
  readonly default?: Text;
  readonly kind: DispatchInputType;
  readonly options: readonly Text[];
}

/** @hime5 fu4-workflow-model.model.workflow-dispatch-event */
export interface WorkflowDispatchEvent extends Position {
  readonly type: "workflow_dispatch";
  readonly inputs: Readonly<Record<string, DispatchInput>>;
}

/** @hime5 fu4-workflow-model.model.repository-dispatch-event */
export interface RepositoryDispatchEvent {
  readonly type: "repository_dispatch";
  readonly types: readonly Text[];
}

/** @hime5 fu4-workflow-model.model.call-input-type-by-name */
export const CALL_INPUT_TYPE = {
  invalid: "invalid",
  boolean: DISPATCH_INPUT_TYPE.boolean,
  number: DISPATCH_INPUT_TYPE.number,
  string: DISPATCH_INPUT_TYPE.string,
} as const;

export type CallInputType = (typeof CALL_INPUT_TYPE)[keyof typeof CALL_INPUT_TYPE];

/** @hime5 fu4-workflow-model.model.call-value-types */
export const CALL_VALUE_TYPES: Readonly<Record<string, CallValueType>> = Struct.omit(
  CALL_INPUT_TYPE,
  ["invalid"],
);

/** @hime5 fu4-workflow-model.model.call-event-input */
export interface CallEventInput extends TriggerParameter {
  readonly id: string;
  readonly default?: Text;
  readonly kind: CallInputType;
}

/** @hime5 fu4-workflow-model.model.call-event-secret */
export type CallEventSecret = TriggerParameter;

/** @hime5 fu4-workflow-model.model.call-event-output */
export interface CallEventOutput {
  readonly name: Text;
  readonly description?: Text;
  readonly value?: Text;
}

/** @hime5 fu4-workflow-model.model.workflow-call-event */
export interface WorkflowCallEvent extends Position {
  readonly type: "workflow_call";
  readonly inputs: readonly CallEventInput[];
  readonly secrets?: Readonly<Record<string, CallEventSecret>>;
  readonly outputs: Readonly<Record<string, CallEventOutput>>;
}

/** @hime5 fu4-workflow-model.model.image-version-event */
export interface ImageVersionEvent {
  readonly type: "image_version";
  readonly names: readonly Text[];
  readonly versions: readonly Text[];
}

/** @hime5 fu4-workflow-model.model.event */
export type Event =
  | WebhookEvent
  | ScheduleEvent
  | WorkflowDispatchEvent
  | RepositoryDispatchEvent
  | WorkflowCallEvent
  | ImageVersionEvent;

/** @hime5 fu4-workflow-model.model.named-text */
export interface NamedText {
  readonly name: Text;
  readonly value: Text;
}

/** @hime5 fu4-workflow-model.model.permissions */
export interface Permissions {
  readonly all?: Text;
  readonly scopes: Readonly<Record<string, NamedText>>;
}

/** @hime5 fu4-workflow-model.model.cache-mode-by-name */
export const CACHE_MODE = {
  read: "read",
  write: "write",
  writeOnly: "write-only",
  none: "none",
} as const;

export const CACHE_MODES = [
  CACHE_MODE.read,
  CACHE_MODE.write,
  CACHE_MODE.writeOnly,
  CACHE_MODE.none,
] as const;

export type CacheMode = (typeof CACHE_MODES)[number];

/** @hime5 fu4-workflow-model.model.defaults-run */
export interface DefaultsRun {
  readonly shell?: Text;
  readonly workingDirectory?: Text;
}

/** @hime5 fu4-workflow-model.model.defaults */
export interface Defaults {
  readonly run?: DefaultsRun;
}

/** @hime5 fu4-workflow-model.model.concurrency */
export interface Concurrency {
  readonly group?: Text;
  readonly cancelInProgress?: Bool;
}

/** @hime5 fu4-workflow-model.model.environment */
export interface Environment {
  readonly name?: Text;
  readonly url?: Text;
  readonly deployment?: Bool;
}

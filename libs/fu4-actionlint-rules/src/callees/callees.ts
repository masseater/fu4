import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import type { Lookup } from "@r_masseater/fu4-github-client/lookups";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { findAction, pinnedActions, popular } from "@r_masseater/fu4-workflow-model/action";
import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import { compositeOf, workflowOf } from "@r_masseater/fu4-workflow-model/documents";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findReusable, pinnedWorkflows } from "@r_masseater/fu4-workflow-model/reusable";
import type { ReusableMetadata } from "@r_masseater/fu4-workflow-model/reusable";
import { actionOf } from "@r_masseater/fu4-workflow-model/visiting";
import type { Job, Step } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Effect, Option, Record as Rec, Result, pipe } from "effect";

/** @hime5 fu4-actionlint-rules.callees.concurrent */
const CONCURRENT = { concurrency: "unbounded" } as const;

const jobsIn = ({ source }: RuleContext): readonly Job[] =>
  pipe(
    Option.fromNullishOr(workflowOf(source).value),
    Option.flatMap(({ jobs }) => Option.fromNullishOr(jobs)),
    Option.match({ onNone: () => [], onSome: Rec.values }),
  );

const stepsIn = (context: RuleContext): readonly Step[] => {
  if (context.kind === INPUT_KIND.action) {
    return pipe(
      Option.fromNullishOr(compositeOf(context.source).value),
      Option.match({ onNone: () => [], onSome: ({ steps }) => steps }),
    );
  }
  return pipe(
    jobsIn(context),
    Arr.flatMap(({ steps }) => steps ?? []),
  );
};

/** @hime5 fu4-actionlint-rules.callees.call */
type Call = Readonly<{ uses?: Text | undefined }>;

const specOf = ({ uses }: Call): readonly string[] =>
  pipe(
    Option.fromNullishOr(uses),
    Option.map(({ value }) => value),
    Option.toArray,
  );

export const remoteActions = (context: RuleContext): GitHubEffect<Lookup<ActionMetadata>> =>
  pipe(
    stepsIn(context),
    Arr.flatMap((step) => Option.toArray(actionOf(step))),
    Arr.flatMap(specOf),
    pinnedActions(context.parseYaml),
    Effect.map((pinned) => (spec) => Option.orElse(popular(spec), () => pinned(spec))),
  );

export const remoteWorkflows = (context: RuleContext): GitHubEffect<Lookup<ReusableMetadata>> =>
  pipe(
    jobsIn(context),
    Arr.flatMap(({ workflowCall }) => Option.toArray(Option.fromNullishOr(workflowCall))),
    Arr.flatMap(specOf),
    pinnedWorkflows(context.parseYaml),
  );

/** @hime5 fu4-actionlint-rules.callees.callees */
export interface Callees {
  readonly action: Lookup<ActionMetadata>;
  readonly workflow: Lookup<ReusableMetadata>;
}

export const calleesOf = (context: RuleContext): GitHubEffect<Callees> =>
  Effect.map(
    Effect.all([remoteActions(context), remoteWorkflows(context)], CONCURRENT),
    ([actions, workflows]): Callees => ({
      action: (spec) =>
        Option.match(findAction(context.project)(spec), {
          onNone: () => actions(spec),
          onSome: Result.match({
            onFailure: Option.none,
            onSuccess: ({ metadata }) => Option.some(metadata),
          }),
        }),
      workflow: (spec) =>
        Option.match(findReusable(context.project)(spec), {
          onNone: () => workflows(spec),
          onSome: Result.getSuccess,
        }),
    }),
  );

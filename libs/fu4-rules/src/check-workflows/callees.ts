import { Array as Arr, Effect, Option, Record as Rec, Result, pipe } from "effect";

import { findAction, pinnedActions, popular } from "#/action/index.ts";
import type { ActionMetadata } from "#/action/index.ts";
import { INPUT_KIND } from "#/fu4.ts";
import type { RuleContext } from "#/fu4.ts";
import type { GitHubEffect } from "#/github/index.ts";
import type { Lookup } from "#/pinned/index.ts";
import { compositeOf, findReusable, pinnedWorkflows, workflowOf } from "#/workflow/index.ts";
import type { Job, ReusableMetadata, Step } from "#/workflow/index.ts";
import type { Text } from "#/yaml/index.ts";

import { actionOf } from "./step.ts";

/** @hime5 fu4-rules.callees.concurrent */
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

/** @hime5 fu4-rules.callees.call */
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

/** @hime5 fu4-rules.callees.callees */
export interface Callees {
  readonly action: Lookup<Result.Result<ActionMetadata, string>>;
  readonly workflow: Lookup<Result.Result<ReusableMetadata, string>>;
}

export const calleesOf = (context: RuleContext): GitHubEffect<Callees> =>
  Effect.map(
    Effect.all([remoteActions(context), remoteWorkflows(context)], CONCURRENT),
    ([actions, workflows]): Callees => ({
      action: (spec) =>
        pipe(
          findAction(context.project)(spec),
          Option.map(Result.map(({ metadata }) => metadata)),
          Option.orElse(() => Option.map(actions(spec), Result.succeed)),
        ),
      workflow: (spec) =>
        pipe(
          findReusable(context.project)(spec),
          Option.orElse(() => Option.map(workflows(spec), Result.succeed)),
        ),
    }),
  );

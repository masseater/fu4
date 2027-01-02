import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Record as Rec, pipe } from "effect";

import { compositeOf, workflowOf } from "#/documents/index.ts";
import type { Composite } from "#/documents/index.ts";
import type { Event, Job, Step, Workflow } from "#/workflow-tree/index.ts";

import { given } from "./finding.ts";
import type { Check, Finding } from "./finding.ts";

/** @hime5 fu4-workflow-model.visiting.checks */
export interface Checks {
  readonly workflowPre?: Check<Workflow>;
  readonly jobPre?: Check<Job>;
  readonly step?: Check<Step>;
  readonly jobPost?: Check<Job>;
  readonly workflowPost?: Check<Workflow>;
  readonly compositePre?: Check<Composite>;
  readonly compositePost?: Check<Composite>;
}

const nothing = (): readonly Finding[] => [];

const inSteps =
  ({ step = nothing }: Checks): Check<readonly Step[]> =>
  (steps) =>
    pipe(steps, Arr.flatMap(step));

const inJob =
  (checks: Checks): Check<Job> =>
  (job) => {
    const { jobPre = nothing, jobPost = nothing } = checks;
    return [...jobPre(job), ...given(inSteps(checks))(job.steps), ...jobPost(job)];
  };

const inWorkflow =
  (checks: Checks): Check<Workflow> =>
  (workflow) => {
    const { workflowPre = nothing, workflowPost = nothing } = checks;
    return [
      ...workflowPre(workflow),
      ...pipe(Rec.values(workflow.jobs ?? {}), Arr.flatMap(inJob(checks))),
      ...workflowPost(workflow),
    ];
  };

const inComposite =
  (checks: Checks): Check<Composite> =>
  (composite) => {
    const { compositePre = nothing, compositePost = nothing } = checks;
    return [
      ...compositePre(composite),
      ...inSteps(checks)(composite.steps),
      ...compositePost(composite),
    ];
  };

export const findingsIn =
  ({ kind, source }: RuleContext): Check<Checks> =>
  (checks) => {
    if (kind === INPUT_KIND.action) {
      return given(inComposite(checks))(compositeOf(source).value);
    }
    return given(inWorkflow(checks))(workflowOf(source).value);
  };

export const eachEvent =
  (check: Check<Event>): Check<Workflow> =>
  (workflow) =>
    pipe(workflow.on ?? [], Arr.flatMap(check));

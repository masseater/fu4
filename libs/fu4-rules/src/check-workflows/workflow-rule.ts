import { Function as Fn, Option, Record as Rec } from "effect";

import { defineRule } from "#/fu4.ts";
import type { Rule, RuleContext, Source } from "#/fu4.ts";
import { optional } from "#/record/index.ts";
import { workflowOf } from "#/workflow/index.ts";
import type { Job, Step, Workflow, Event } from "#/workflow/index.ts";
import { lengthAt } from "#/yamlpath/index.ts";
import type { Place } from "#/yamlpath/index.ts";

/** @hime5 fu4-rules.check-workflows.visitor */
export interface Visitor {
  readonly workflowPre: (workflow: Workflow) => void;
  readonly jobPre: (job: Job) => void;
  readonly step: (step: Step) => void;
  readonly jobPost: (job: Job) => void;
  readonly workflowPost: (workflow: Workflow) => void;
}

/** @hime5 fu4-rules.check-workflows.noop-visitor */
const NOOP: Visitor = {
  workflowPre: Fn.constVoid,
  jobPre: Fn.constVoid,
  step: Fn.constVoid,
  jobPost: Fn.constVoid,
  workflowPost: Fn.constVoid,
};

export const noop = (): Visitor => NOOP;

/** @hime5 fu4-rules.check-workflows.fail */
export type Fail = (at: Place, message: string) => void;

export const eachEvent =
  (check: (event: Event) => void) =>
  (workflow: Workflow): void => {
    for (const event of Option.getOrElse(Option.fromNullishOr(workflow.on), () => [])) {
      check(event);
    }
  };

export interface VisitorRule<Visits extends Visitor> {
  readonly description: string;
  readonly docs?: string | undefined;
  readonly phase?: number | undefined;
  readonly readsOtherFiles?: boolean | undefined;
  readonly visitor: (fail: Fail, context: RuleContext) => Visits;
}

export const failIn =
  ({ report, source }: RuleContext): Fail =>
  (at, message) => {
    report({
      line: at.line,
      column: at.column,
      message,
      ...optional("length")(lengthAt(source)(at)),
    });
  };

const visitJob = (visitor: Visitor, job: Job): void => {
  visitor.jobPre(job);
  for (const step of Option.getOrElse(Option.fromNullishOr(job.steps), () => [])) {
    visitor.step(step);
  }
  visitor.jobPost(job);
};

const visit = (visitor: Visitor, workflow: Workflow): void => {
  visitor.workflowPre(workflow);
  for (const job of Option.fromNullishOr(workflow.jobs).pipe(
    Option.getOrElse(() => ({})),
    Rec.values,
  )) {
    visitJob(visitor, job);
  }
  visitor.workflowPost(workflow);
};

export const visitWorkflow = (visitor: Visitor, source: Source): void => {
  for (const workflow of Option.toArray(Option.fromNullishOr(workflowOf(source).value))) {
    visit(visitor, workflow);
  }
};

export const workflowRule = (rule: VisitorRule<Visitor>): Rule =>
  defineRule({
    meta: {
      description: rule.description,
      docs: rule.docs,
      kinds: ["workflow"],
      phase: rule.phase,
      readsOtherFiles: rule.readsOtherFiles ?? false,
    },
    check: (context) => {
      visitWorkflow(rule.visitor(failIn(context), context), context.source);
    },
  });

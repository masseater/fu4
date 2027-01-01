import { defineRule } from "@r_masseater/fu4";
import type { Rule, RuleContext, Source } from "@r_masseater/fu4-rule-kit/engine";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import { lengthAt } from "@r_masseater/fu4-rule-kit/yamlpath";
import type { Place } from "@r_masseater/fu4-rule-kit/yamlpath";
import { Function as Fn, Option, Record as Rec } from "effect";

import { workflowOf } from "#/documents/index.ts";
import type { Event, Job, Step, Workflow } from "#/model/index.ts";

/** @hime5 fu4-workflow-model.visiting.visitor */
export interface Visitor {
  readonly workflowPre: (workflow: Workflow) => void;
  readonly jobPre: (job: Job) => void;
  readonly step: (step: Step) => void;
  readonly jobPost: (job: Job) => void;
  readonly workflowPost: (workflow: Workflow) => void;
}

/** @hime5 fu4-workflow-model.visiting.noop-visitor */
const NOOP: Visitor = {
  workflowPre: Fn.constVoid,
  jobPre: Fn.constVoid,
  step: Fn.constVoid,
  jobPost: Fn.constVoid,
  workflowPost: Fn.constVoid,
};

export const noop = (): Visitor => NOOP;

/** @hime5 fu4-workflow-model.visiting.fail */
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

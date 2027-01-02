import { INPUT_KIND, defineRule } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule, RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { Function as Fn } from "effect";

import { problemAt } from "#/places/index.ts";
import type { Place } from "#/places/index.ts";
import type { Job, Step, Workflow } from "#/workflow-tree/index.ts";

import { findingsIn } from "./checks.ts";
import type { Check } from "./finding.ts";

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
type Fail = (at: Place, message: string) => void;

/** @hime5 fu4-workflow-model.visiting.visitor-rule */
export interface VisitorRule {
  readonly description: string;
  readonly docs?: string | undefined;
  readonly visitor: (fail: Fail, context: RuleContext) => Visitor;
}

const calling =
  <Node>(visit: (node: Node) => void): Check<Node> =>
  (node) => {
    visit(node);
    return [];
  };

export const workflowRule = ({ description, docs, visitor }: VisitorRule): Rule =>
  defineRule({
    meta: { description, docs, kinds: [INPUT_KIND.workflow] },
    check: (context) => {
      const fail: Fail = (at, message) => {
        context.report(problemAt(context.source)(at, message));
      };
      const visits = visitor(fail, context);
      findingsIn(context)({
        workflowPre: calling(visits.workflowPre),
        jobPre: calling(visits.jobPre),
        step: calling(visits.step),
        jobPost: calling(visits.jobPost),
        workflowPost: calling(visits.workflowPost),
      });
    },
  });

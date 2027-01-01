import { defineRule } from "@r_masseater/fu4";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule, RuleContext, Source } from "@r_masseater/fu4-rule-kit/engine";
import { Function as Fn, Option } from "effect";

import { compositeOf } from "#/documents/index.ts";
import type { Composite } from "#/documents/index.ts";

import { failIn, visitWorkflow } from "./workflow-rule.ts";
import type { Visitor, VisitorRule } from "./workflow-rule.ts";

/** @hime5 fu4-workflow-model.visiting.step-visitor */
export interface StepVisitor extends Visitor {
  readonly compositePre?: (composite: Composite) => void;
  readonly compositePost?: (composite: Composite) => void;
}

const visitComposite = (visitor: StepVisitor, source: Source): void => {
  const { compositePre = Fn.constVoid, compositePost = Fn.constVoid } = visitor;
  for (const composite of Option.toArray(Option.fromNullishOr(compositeOf(source).value))) {
    compositePre(composite);
    for (const step of composite.steps) {
      visitor.step(step);
    }
    compositePost(composite);
  }
};

export const visitSteps =
  ({ kind, source }: RuleContext) =>
  (visitor: StepVisitor): void => {
    if (kind === INPUT_KIND.action) {
      visitComposite(visitor, source);
    } else {
      visitWorkflow(visitor, source);
    }
  };

export const stepRule = (rule: VisitorRule<StepVisitor>): Rule =>
  defineRule({
    meta: {
      description: rule.description,
      docs: rule.docs,
      kinds: ["workflow", "action"],
      phase: rule.phase,
      readsOtherFiles: rule.readsOtherFiles ?? false,
    },
    check: (context) => {
      visitSteps(context)(rule.visitor(failIn(context), context));
    },
  });

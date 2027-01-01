import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import { defineRule } from "@r_masseater/fu4-rule-kit/engine";
import type { InputKind, Rule, RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { failIn, visitSteps } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, StepVisitor, VisitorRule } from "@r_masseater/fu4-workflow-model/visiting";
import { Effect } from "effect";

export interface CallingRule<Called> extends Pick<
  VisitorRule<StepVisitor>,
  "description" | "docs" | "phase"
> {
  readonly kinds: readonly InputKind[];
  readonly reads: (context: RuleContext) => GitHubEffect<Called>;
  readonly visitor: (fail: Fail, context: RuleContext, called: Called) => StepVisitor;
}

export const callingRule = <Called>({
  description,
  docs,
  kinds,
  phase,
  reads,
  visitor,
}: CallingRule<Called>): Rule =>
  defineRule({
    meta: { description, docs, kinds, phase, readsOtherFiles: true },
    check: (context) =>
      reads(context).pipe(
        Effect.map((called) => visitor(failIn(context), context, called)),
        Effect.map(visitSteps(context)),
        Effect.orDie,
      ),
  });

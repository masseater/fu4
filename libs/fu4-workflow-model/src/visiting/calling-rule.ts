import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import { defineRule } from "@r_masseater/fu4-rule-kit/engine";
import type { InputKind, Rule, RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { Effect } from "effect";

import { visitSteps } from "./step-rule.ts";
import type { StepVisitor } from "./step-rule.ts";
import { failIn } from "./workflow-rule.ts";
import type { Fail, VisitorRule } from "./workflow-rule.ts";

export interface CallingRule<Called> extends Pick<
  VisitorRule<StepVisitor>,
  "description" | "docs"
> {
  readonly kinds: readonly InputKind[];
  readonly reads: (context: RuleContext) => GitHubEffect<Called>;
  readonly visitor: (fail: Fail, context: RuleContext, called: Called) => StepVisitor;
}

export const callingRule = <Called>({
  description,
  docs,
  kinds,
  reads,
  visitor,
}: CallingRule<Called>): Rule =>
  defineRule({
    meta: { description, docs, kinds, readsOtherFiles: true },
    check: (context) =>
      reads(context).pipe(
        Effect.map((called) => visitor(failIn(context), context, called)),
        Effect.map(visitSteps(context)),
        Effect.orDie,
      ),
  });

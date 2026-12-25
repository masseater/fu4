import { Effect } from "effect";

import { defineRule } from "#/fu4.ts";
import type { InputKind, Rule, RuleContext } from "#/fu4.ts";
import type { GitHubEffect } from "#/github/index.ts";

import { visitSteps } from "./step-rule.ts";
import type { StepVisitor } from "./step-rule.ts";
import { failIn } from "./workflow-rule.ts";
import type { Fail, VisitorRule } from "./workflow-rule.ts";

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

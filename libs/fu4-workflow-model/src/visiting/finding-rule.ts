import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import { defineRule } from "@r_masseater/fu4-rule-kit/engine";
import type { InputKind, Rule, RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { Effect } from "effect";

import { problemAt } from "#/places/index.ts";

import { findingsIn } from "./checks.ts";
import type { Checks } from "./checks.ts";

/** @hime5 fu4-workflow-model.visiting.described-rule */
interface DescribedRule {
  readonly description: string;
  readonly docs: string;
  readonly kinds: readonly InputKind[];
}

const reported =
  (context: RuleContext) =>
  (checks: Checks): void => {
    for (const { at, message } of findingsIn(context)(checks)) {
      context.report(problemAt(context.source)(at, message));
    }
  };

/** @hime5 fu4-workflow-model.visiting.finding-rule */
export interface FindingRule extends DescribedRule {
  readonly checks: (context: RuleContext) => Checks;
}

export const findingRule = ({ checks, ...meta }: FindingRule): Rule =>
  defineRule({
    meta,
    check: (context) => {
      reported(context)(checks(context));
    },
  });

export interface CallingRule<Called> extends DescribedRule {
  readonly reads: (context: RuleContext) => GitHubEffect<Called>;
  readonly checks: (context: RuleContext, called: Called) => Checks;
}

export const callingRule = <Called>({ reads, checks, ...meta }: CallingRule<Called>): Rule =>
  defineRule({
    meta: { ...meta, readsOtherFiles: true },
    check: (context) =>
      reads(context).pipe(
        Effect.map((called) => checks(context, called)),
        Effect.map(reported(context)),
        Effect.orDie,
      ),
  });

import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";

import { calleesOf, callingRule } from "#/callees/index.ts";
import { expressionVisitor } from "#/expression/index.ts";

/** @hime5 fu4-actionlint-rules.expression-rule.after-calls */
const AFTER_CALLS = 1;

/** @hime5 fu4-actionlint-rules.expression-rule.rule */
export const expression: Rule = callingRule({
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  phase: AFTER_CALLS,
  description: "Reports type errors, undefined properties and untrusted inputs in expressions",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-type-check-expression",
  reads: calleesOf,
  visitor: (fail, context, callees) => expressionVisitor({ fail, context, callees }),
});

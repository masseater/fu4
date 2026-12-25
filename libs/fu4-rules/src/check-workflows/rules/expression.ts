import { calleesOf } from "#/check-workflows/callees.ts";
import { callingRule } from "#/check-workflows/calling-rule.ts";
import { expressionVisitor } from "#/check-workflows/expression/index.ts";
import { INPUT_KIND } from "#/fu4.ts";
import type { Rule } from "#/fu4.ts";

/** @hime5 fu4-rules.expression.after-calls */
const AFTER_CALLS = 1;

/** @hime5 fu4-rules.expression.rule */
export const expression: Rule = callingRule({
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  phase: AFTER_CALLS,
  description: "Reports type errors, undefined properties and untrusted inputs in expressions",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-type-check-expression",
  reads: calleesOf,
  visitor: (fail, context, callees) => expressionVisitor({ fail, context, callees }),
});

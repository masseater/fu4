import { expressionVisitor } from "#/check-workflows/expression/index.ts";
import { workflowRule } from "#/check-workflows/workflow-rule.ts";
import type { Visitor } from "#/check-workflows/workflow-rule.ts";
import type { Rule } from "#/fu4.ts";

/** @hime5 fu4-rules.expression.after-calls */
const AFTER_CALLS = 1;

/** @hime5 fu4-rules.expression.rule */
export const expression: Rule = workflowRule({
  phase: AFTER_CALLS,
  readsOtherFiles: true,
  description: "Reports type errors, undefined properties and untrusted inputs in expressions",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-type-check-expression",
  visitor: (fail, context): Visitor => expressionVisitor({ fail, context }),
});

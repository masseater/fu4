import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { callingRule } from "@r_masseater/fu4-workflow-model/visiting";

import { calleesOf } from "#/callees/index.ts";

import { expressionVisitor } from "./visitor.ts";

/** @hime5 fu4-actionlint-rules.expression.rule */
export const expression: Rule = callingRule({
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  description: "Reports type errors, undefined properties and untrusted inputs in expressions",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-type-check-expression",
  reads: calleesOf,
  visitor: (fail, context, callees) => expressionVisitor({ fail, context, callees }),
});

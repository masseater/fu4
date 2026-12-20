import { definePlugin } from "@r_masseater/fu4";
import type { Plugin } from "@r_masseater/fu4";

import {
  expression,
  JOB_RULES,
  STEP_RULES,
  syntaxCheck,
  TRIGGER_RULES,
  WORKFLOW_RULES,
} from "./rules/index.ts";

/** @hime5 fu4-rules.check-workflows.actionlint-plugin */
export const actionlintPlugin: Plugin = definePlugin({
  rules: {
    "syntax-check": syntaxCheck,
    ...WORKFLOW_RULES,
    ...TRIGGER_RULES,
    ...JOB_RULES,
    ...STEP_RULES,
    expression,
  },
});
export { actionOf, runOf } from "./step.ts";
export { NOOP, workflowRule } from "./workflow-rule.ts";
export type { Fail, Visitor, WorkflowRule } from "./workflow-rule.ts";

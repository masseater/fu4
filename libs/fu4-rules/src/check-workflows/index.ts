import { definePlugin } from "#/fu4.ts";
import type { Plugin } from "#/fu4.ts";
import { strictRules } from "#/plugin-settings.ts";

import {
  expression,
  JOB_RULES,
  STEP_RULES,
  syntaxCheck,
  TRIGGER_RULES,
  WORKFLOW_RULES,
} from "./rules/index.ts";
import { readSettings } from "./settings.ts";

/** @hime5 fu4-rules.check-workflows.actionlint-plugin */
export const actionlintPlugin: Plugin = definePlugin({
  rules: strictRules(readSettings)({
    "syntax-check": syntaxCheck,
    ...WORKFLOW_RULES,
    ...TRIGGER_RULES,
    ...JOB_RULES,
    ...STEP_RULES,
    expression,
  }),
});
export { actionOf, runOf } from "./step.ts";
export { stepRule } from "./step-rule.ts";
export { noop, workflowRule } from "./workflow-rule.ts";
export type { Fail, Visitor } from "./workflow-rule.ts";

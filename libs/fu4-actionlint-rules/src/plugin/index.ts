import { definePlugin } from "@r_masseater/fu4-rule-kit/engine";
import type { Plugin } from "@r_masseater/fu4-rule-kit/engine";
import { strictRules } from "@r_masseater/fu4-rule-kit/plugin-settings";

import { expression } from "#/expression-rule/index.ts";
import { JOB_RULES } from "#/job-rules/index.ts";
import { readSettings } from "#/settings/index.ts";
import { STEP_RULES } from "#/step-rules/index.ts";
import { syntaxCheck } from "#/syntax-check/index.ts";
import { TRIGGER_RULES } from "#/trigger-rules/index.ts";
import { WORKFLOW_RULES } from "#/workflow-rules/index.ts";

/** @hime5 fu4-actionlint-rules.plugin.actionlint-plugin */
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

import { checkAction } from "#/check-workflows/action-uses.ts";
import { remoteActions } from "#/check-workflows/callees.ts";
import { callingRule } from "#/check-workflows/calling-rule.ts";
import { noop } from "#/check-workflows/workflow-rule.ts";
import { INPUT_KIND } from "#/fu4.ts";
import type { Rule } from "#/fu4.ts";

/** @hime5 fu4-rules.check-action.rule */
export const action: Rule = callingRule({
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  description: "Reports malformed uses, unknown action inputs and invalid local action metadata",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-popular-action-inputs",
  reads: remoteActions,
  visitor: (fail, { project }, actions) => ({
    ...noop(),
    step: checkAction({ fail, project, actions }),
  }),
});

import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { callingRule, noop } from "@r_masseater/fu4-workflow-model/visiting";

import { checkAction } from "#/action-uses/index.ts";
import { oncePerSpec, remoteActions } from "#/callees/index.ts";

/** @hime5 fu4-actionlint-rules.step-rules.rule */
export const action: Rule = callingRule({
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  description: "Reports malformed uses, unknown action inputs and invalid local action metadata",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-popular-action-inputs",
  reads: remoteActions,
  visitor: (fail, { project }, actions) => ({
    ...noop(),
    step: checkAction({ fail, project, actions, once: oncePerSpec() }),
  }),
});

import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { WorkflowCall } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { callingRule, noop } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, String as Str, pipe } from "effect";

import { oncePerSpec, remoteWorkflows } from "#/callees/index.ts";

import { checkUses } from "./reusable-uses.ts";

const usesOf = (call: WorkflowCall): Option.Option<Text> =>
  pipe(
    Option.fromNullishOr(call.uses),
    Option.filter((uses) => Str.isNonEmpty(uses.value) && !containsExpression(uses.value)),
  );

/** @hime5 fu4-actionlint-rules.trigger-rules.workflow-call-rule */
export const workflowCall: Rule = callingRule({
  kinds: [INPUT_KIND.workflow],
  description:
    "Reports reusable workflow calls with a malformed uses or inputs and secrets that the callee does not declare",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-workflow-call-syntax",
  reads: remoteWorkflows,
  visitor: (fail, { project }, workflows) => {
    const once = oncePerSpec();
    return {
      ...noop(),
      jobPre: (job): void => {
        for (const call of Option.toArray(Option.fromNullishOr(job.workflowCall))) {
          for (const uses of Option.toArray(usesOf(call))) {
            checkUses({ fail, project, workflows, once }, call, uses);
          }
        }
      },
    };
  },
});

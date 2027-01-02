import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { findingRule, given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { BoolOrExpression, Concurrency } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, pipe } from "effect";

/**
 * @hime5 fu4-rules.practices.workflow-cancel-rule
 * @internal
 */
export const workflowCancel: Rule = findingRule({
  description:
    "Reports cancel-in-progress on the concurrency of a workflow that a push starts, because a newer push then stops a deploy that is running and leaves it half done",
  docs: "https://docs.github.com/en/actions/using-jobs/using-concurrency",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({
    workflowPre: ({ on, concurrency }): readonly Finding[] => {
      const pushed = pipe(
        on ?? [],
        Arr.some((event) => event.type === "webhook" && event.hook.value === EVENT.push),
      );
      return given(({ cancelInProgress }: Concurrency) =>
        given((cancels: BoolOrExpression) =>
          when(pushed && cancels.value, () => ({
            at: cancels,
            message:
              "cancels in progress for the whole workflow that a push starts. A newer push then stops a deploy that is running and leaves it half done. Put `cancel-in-progress: true` on the `concurrency` of the jobs that a later push redoes, and leave the deploy and release jobs on the default.",
          })),
        )(cancelInProgress),
      )(concurrency);
    },
  }),
});

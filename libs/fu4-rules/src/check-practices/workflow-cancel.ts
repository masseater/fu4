import { Array as Arr, Option, pipe } from "effect";

import { noop, workflowRule } from "#/check-workflows/index.ts";
import type { Visitor } from "#/check-workflows/index.ts";
import type { Rule } from "#/fu4.ts";
import type { Event } from "#/workflow/index.ts";

/** @hime5 fu4-rules.workflow-cancel.push-event */
const PUSH = "push";

/**
 * @hime5 fu4-rules.workflow-cancel.rule
 * @internal
 */
export const workflowCancel: Rule = workflowRule({
  description:
    "Reports cancel-in-progress on the concurrency of a workflow that a push starts, because a newer push then stops a deploy that is running and leaves it half done",
  docs: "https://docs.github.com/en/actions/using-jobs/using-concurrency",
  visitor: (fail): Visitor => ({
    ...noop(),
    workflowPre: (workflow): void => {
      const pushed = pipe(
        Option.fromNullishOr(workflow.on),
        Option.getOrElse((): readonly Event[] => []),
        Arr.some((event) => event.type === "webhook" && event.hook.value === PUSH),
      );
      const cancels = pipe(
        Option.fromNullishOr(workflow.concurrency),
        Option.flatMap(({ cancelInProgress }) => Option.fromNullishOr(cancelInProgress)),
        Option.filter(({ value }) => pushed && value),
        Option.toArray,
      );
      for (const found of cancels) {
        fail(
          found,
          "cancels in progress for the whole workflow that a push starts. A newer push then stops a deploy that is running and leaves it half done. Put `cancel-in-progress: true` on the `concurrency` of the jobs that a later push redoes, and leave the deploy and release jobs on the default.",
        );
      }
    },
  }),
});

import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import type { Bool, Concurrency } from "@r_masseater/fu4-workflow-model/model";
import { noop, workflowRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Predicate, pipe } from "effect";

/** @hime5 fu4-rules.practices.job-timeout */
const JOB_TIMEOUT = 360;

const written =
  (expected: boolean) =>
  (flag: Bool | undefined): Option.Option<Bool> =>
    pipe(
      Option.fromNullishOr(flag),
      Option.filter((found) => Predicate.isUndefined(found.expression) && found.value === expected),
    );

const keepsRunning =
  (fail: Fail) =>
  (concurrency: Concurrency | undefined): void => {
    const cancels = pipe(
      Option.fromNullishOr(concurrency),
      Option.flatMap((found) => written(false)(found.cancelInProgress)),
    );
    for (const found of Option.toArray(cancels)) {
      fail(found, "sets `cancel-in-progress: false`, which is the default. Remove it.");
    }
  };

/**
 * @hime5 fu4-rules.practices.rule
 * @internal
 */
export const defaultValue: Rule = workflowRule({
  description:
    "Reports `strategy.fail-fast: true`, `concurrency.cancel-in-progress: false` and a job's `timeout-minutes: 360`, because GitHub Actions already uses these values when they are left out",
  docs: "https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax",
  visitor: (fail): Visitor => ({
    ...noop(),
    workflowPre: (workflow): void => {
      keepsRunning(fail)(workflow.concurrency);
    },
    jobPre: (job): void => {
      keepsRunning(fail)(job.concurrency);
      const failsFast = pipe(
        Option.fromNullishOr(job.strategy),
        Option.flatMap((strategy) => written(true)(strategy.failFast)),
      );
      for (const found of Option.toArray(failsFast)) {
        fail(found, "sets `fail-fast: true`, which is the default. Remove it.");
      }
      const timeout = pipe(
        Option.fromNullishOr(job.timeoutMinutes),
        Option.filter(
          (found) => Predicate.isUndefined(found.expression) && found.value === JOB_TIMEOUT,
        ),
      );
      if (Option.isSome(timeout)) {
        fail(job.id, "sets `timeout-minutes: 360`, which is the default for a job. Remove it.");
      }
    },
  }),
});

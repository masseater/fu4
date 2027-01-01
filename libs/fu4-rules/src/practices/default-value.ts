import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import type {
  Bool,
  Concurrency,
  Job,
  NumberValue,
  Strategy,
} from "@r_masseater/fu4-workflow-model/model";
import { findingRule, given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Predicate } from "effect";

/** @hime5 fu4-rules.practices.job-timeout */
const JOB_TIMEOUT = 360;

const isWritten =
  (expected: boolean) =>
  ({ expression, value }: Bool): boolean =>
    Predicate.isUndefined(expression) && value === expected;

/** @hime5 fu4-rules.practices.keeps-running */
const keepsRunning = given(({ cancelInProgress }: Concurrency) =>
  given((flag: Bool) =>
    when(isWritten(false)(flag), () => ({
      at: flag,
      message: "sets `cancel-in-progress: false`, which is the default. Remove it.",
    })),
  )(cancelInProgress),
);

/** @hime5 fu4-rules.practices.fails-fast */
const failsFast = given(({ failFast }: Strategy) =>
  given((flag: Bool) =>
    when(isWritten(true)(flag), () => ({
      at: flag,
      message: "sets `fail-fast: true`, which is the default. Remove it.",
    })),
  )(failFast),
);

const waitsLong = ({ id, timeoutMinutes }: Job): readonly Finding[] =>
  given(({ expression, value }: NumberValue) =>
    when(Predicate.isUndefined(expression) && value === JOB_TIMEOUT, () => ({
      at: id,
      message: "sets `timeout-minutes: 360`, which is the default for a job. Remove it.",
    })),
  )(timeoutMinutes);

/**
 * @hime5 fu4-rules.practices.rule
 * @internal
 */
export const defaultValue: Rule = findingRule({
  description:
    "Reports `strategy.fail-fast: true`, `concurrency.cancel-in-progress: false` and a job's `timeout-minutes: 360`, because GitHub Actions already uses these values when they are left out",
  docs: "https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({
    workflowPre: ({ concurrency }) => keepsRunning(concurrency),
    jobPre: (job) => [
      ...keepsRunning(job.concurrency),
      ...failsFast(job.strategy),
      ...waitsLong(job),
    ],
  }),
});

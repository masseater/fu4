import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Job, Matrix } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { noop, workflowRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe } from "effect";

import { settingsOf } from "#/settings/index.ts";

import { trackerOf } from "./label-conflicts.ts";
import type { Tracker } from "./label-conflicts.ts";
import { labelsInMatrix } from "./matrix-labels.ts";
import { INVALID, labelVerifier } from "./runners.ts";
import type { Compat } from "./runners.ts";

/** @hime5 fu4-actionlint-rules.job-rules.single */
const SINGLE = 1;

const isValid = (compat: Compat): boolean => Arr.isReadonlyArrayNonEmpty(compat);

/** @hime5 fu4-actionlint-rules.job-rules.checker */
interface Checker {
  readonly verify: (label: Text) => Compat;
  readonly matrix: Option.Option<Matrix>;
  readonly tracker: Tracker;
}

const checkExpression = (checker: Checker, label: Text): void => {
  const labels = labelsInMatrix(checker.matrix)(label);
  const compats = pipe(
    labels,
    Arr.map((each) => checker.verify(each)),
    Arr.zip(labels),
    Arr.map(([compat, each]): Compat => {
      if (isValid(compat) && !checker.tracker.conflictFree(compat, each)) {
        return INVALID;
      }
      return compat;
    }),
  );
  for (const [compat, each] of Arr.zip(compats, labels)) {
    if (isValid(compat)) {
      checker.tracker.remember(compat, each);
    }
  }
};

const checkLabel =
  (checker: Checker) =>
  (label: Text): void => {
    if (containsExpression(label.value)) {
      checkExpression(checker, label);
      return;
    }
    const compat = checker.verify(label);
    if (isValid(compat) && checker.tracker.conflictFree(compat, label)) {
      checker.tracker.remember(compat, label);
    }
  };

const matrixOf = (job: Job): Option.Option<Matrix> =>
  pipe(
    Option.fromNullishOr(job.strategy),
    Option.flatMap((strategy) => Option.fromNullishOr(strategy.matrix)),
  );

const checkSingle = (checker: Checker, label: Text): void => {
  if (containsExpression(label.value)) {
    for (const found of labelsInMatrix(checker.matrix)(label)) {
      checker.verify(found);
    }
    return;
  }
  checker.verify(label);
};

const checkJob =
  (fail: Fail, known: readonly string[]) =>
  (job: Job): void => {
    for (const runner of Option.toArray(Option.fromNullishOr(job.runsOn))) {
      const checker: Checker = {
        verify: labelVerifier(fail, known),
        matrix: matrixOf(job),
        tracker: trackerOf(fail),
      };
      if (runner.labels.length === SINGLE) {
        for (const single of runner.labels) {
          checkSingle(checker, single);
        }
        return;
      }
      const labels = Option.match(Option.fromNullishOr(runner.labelsExpression), {
        onNone: () => runner.labels,
        onSome: (expression) => [expression],
      });
      for (const label of labels) {
        checkLabel(checker)(label);
      }
    }
  };

/** @hime5 fu4-actionlint-rules.job-rules.runner-label-rule */
export const runnerLabel: Rule = workflowRule({
  description: "Reports runs-on labels that no runner provides and labels that cannot run together",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-runner-labels",
  visitor: (fail, context): Visitor => ({
    ...noop(),
    jobPre: checkJob(fail, settingsOf(context).runnerLabels),
  }),
});

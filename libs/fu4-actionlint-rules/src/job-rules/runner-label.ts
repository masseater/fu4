import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findingRule, given, matrixOf } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import type { Job, Matrix, Runner } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe } from "effect";

import { conflictsIn } from "./label-conflicts.ts";
import { labelsInMatrix } from "./matrix-labels.ts";
import { checkKnown } from "./runners.ts";

const labelsOf = (runner: Runner): readonly Text[] =>
  Option.match(Option.fromNullishOr(runner.labelsExpression), {
    onNone: () => runner.labels,
    onSome: (expression) => [expression],
  });

const groupOf =
  (matrix: Option.Option<Matrix>) =>
  (label: Text): readonly Text[] => {
    if (containsExpression(label.value)) {
      return labelsInMatrix(matrix)(label);
    }
    return [label];
  };

const checkRunner =
  (job: Job): Check<Runner> =>
  (runner) => {
    const inGroup = groupOf(matrixOf(job));
    const groups = pipe(labelsOf(runner), Arr.map(inGroup));
    return [...pipe(Arr.flatten(groups), Arr.flatMap(checkKnown)), ...conflictsIn(groups)];
  };

/** @hime5 fu4-actionlint-rules.job-rules.runner-label-rule */
export const runnerLabel: Rule = findingRule({
  description: "Reports runs-on labels that no runner provides and labels that cannot run together",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-runner-labels",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({
    jobPre: (job) => given(checkRunner(job))(job.runsOn),
  }),
});

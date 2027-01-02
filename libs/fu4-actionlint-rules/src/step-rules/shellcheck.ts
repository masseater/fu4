import { shellcheck as checkShell } from "@r_masseater/fu4-bash-checks";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, Rule, RuleContext, Source } from "@r_masseater/fu4-rule-kit/engine";
import { positionIn } from "@r_masseater/fu4-workflow-model/places";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findingRule, runOf } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Checks, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { Step } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Result } from "effect";

import { maskExpressions, unmaskedOffset } from "./masking.ts";
import { defaultShellName, jobShell, runsInCheckedShell } from "./run-shell.ts";

const checkedScript =
  (inherited: Option.Option<string>) =>
  (step: Step): Option.Option<Text> =>
    pipe(
      runOf(step),
      Option.filter(runsInCheckedShell(inherited)),
      Option.flatMap((run) => Option.fromNullishOr(run.run)),
    );

const placeIn =
  (source: Source, script: Text) =>
  (offset: number): Position =>
    positionIn(source)(script, unmaskedOffset(script.value)(offset));

const checkScript =
  ({ source, parseScript }: RuleContext): Check<Text> =>
  (script) => {
    const placeOf = placeIn(source, script);
    return Result.match(checkShell(parseScript)(maskExpressions(script.value)), {
      onFailure: ({ start, reason }) => [
        { at: placeOf(start), message: `this script cannot be read as bash: ${reason}` },
      ],
      onSuccess: Arr.map(({ start, message }) => ({
        at: placeOf(start),
        message: `shellcheck reported issue in this script: ${message}`,
      })),
    });
  };

/** @hime5 fu4-actionlint-rules.step-rules.shellcheck-rule */
export const shellcheck: Rule = findingRule({
  description:
    "Reports shellcheck findings in bash and sh run scripts, and scripts bash cannot read",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-shellcheck-integ",
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  checks: (context): Checks => {
    let workflowShell = Option.none<string>();
    let inherited = Option.none<string>();
    return {
      workflowPre: (workflow): readonly Finding[] => {
        workflowShell = defaultShellName(workflow.defaults);
        return [];
      },
      jobPre: (job): readonly Finding[] => {
        inherited = jobShell(job, workflowShell);
        return [];
      },
      step: (step) =>
        pipe(checkedScript(inherited)(step), Option.toArray, Arr.flatMap(checkScript(context))),
    };
  },
});

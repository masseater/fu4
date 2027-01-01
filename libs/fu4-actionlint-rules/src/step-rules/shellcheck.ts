import { shellcheck as checkShell } from "@r_masseater/fu4-bash-checks/shell";
import type { Position, Rule, Source } from "@r_masseater/fu4-rule-kit/engine";
import type { Step } from "@r_masseater/fu4-workflow-model/model";
import { positionIn } from "@r_masseater/fu4-workflow-model/places";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { noop, runOf, stepRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Result, pipe } from "effect";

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

/** @hime5 fu4-actionlint-rules.step-rules.shellcheck-rule */
export const shellcheck: Rule = stepRule({
  description:
    "Reports shellcheck findings in bash and sh run scripts, and scripts bash cannot read",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-shellcheck-integ",
  visitor: (fail, context): Visitor => {
    const problemsIn = checkShell(context.parseScript);
    let workflowShell = Option.none<string>();
    let inherited = Option.none<string>();
    return {
      ...noop(),
      workflowPre: (workflow): void => {
        workflowShell = defaultShellName(workflow.defaults);
      },
      jobPre: (job): void => {
        inherited = jobShell(job, workflowShell);
      },
      step: (step): void => {
        for (const script of Option.toArray(checkedScript(inherited)(step))) {
          const placeOf = placeIn(context.source, script);
          Result.match(problemsIn(maskExpressions(script.value)), {
            onFailure: ({ start, reason }) => {
              fail(placeOf(start), `this script cannot be read as bash: ${reason}`);
            },
            onSuccess: (problems) => {
              for (const { start, message } of problems) {
                fail(placeOf(start), `shellcheck reported issue in this script: ${message}`);
              }
            },
          });
        }
      },
    };
  },
});

import { checkShell, describeFinding, parseableScript } from "@r_masseater/fu4-bash-checks/shell";
import { SCRIPT_LANGUAGE } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, Rule, Source } from "@r_masseater/fu4-rule-kit/engine";
import type { Step } from "@r_masseater/fu4-workflow-model/model";
import { positionIn } from "@r_masseater/fu4-workflow-model/places";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { noop, runOf, stepRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Result, pipe } from "effect";

import {
  isChecked,
  runnerShell,
  sanitize,
  shellOf,
  stepShell,
  unsanitized,
} from "#/script/index.ts";
import type { Shells } from "#/script/index.ts";

const checkedRun =
  (shells: Readonly<Shells>) =>
  (step: Step): Option.Option<Text> =>
    pipe(
      runOf(step),
      Option.filter((run) => isChecked(stepShell(shells)(run))),
      Option.flatMap((run) => Option.fromNullishOr(run.run)),
    );

const placeIn =
  (source: Source, script: Text) =>
  (offset: number): Position =>
    positionIn(source)(script, unsanitized(script.value)(offset));

/** @hime5 fu4-actionlint-rules.step-rules.shellcheck-rule */
export const shellcheck: Rule = stepRule({
  description:
    "Reports shellcheck findings in bash and sh run scripts, and scripts bash cannot read",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-shellcheck-integ",
  visitor: (fail, context): Visitor => {
    const shells: Shells = { workflow: Option.none(), job: Option.none(), runner: Option.none() };
    return {
      ...noop(),
      workflowPre: (workflow): void => {
        shells.workflow = shellOf(workflow.defaults);
      },
      jobPre: (job): void => {
        shells.job = shellOf(job.defaults);
        shells.runner = runnerShell(job);
      },
      jobPost: (): void => {
        shells.job = Option.none();
        shells.runner = Option.none();
      },
      step: (step): void => {
        for (const script of Option.toArray(checkedRun(shells)(step))) {
          const placeOf = placeIn(context.source, script);
          const parseable = parseableScript(sanitize(script.value));
          Result.match(checkShell(context.parseScript(SCRIPT_LANGUAGE.bash, parseable)), {
            onFailure: ({ start, reason }) => {
              fail(placeOf(start), `this script cannot be read as bash: ${reason}`);
            },
            onSuccess: (findings) => {
              for (const finding of findings) {
                fail(
                  placeOf(finding.start),
                  `shellcheck reported issue in this script: ${describeFinding(finding)}`,
                );
              }
            },
          });
        }
      },
    };
  },
});

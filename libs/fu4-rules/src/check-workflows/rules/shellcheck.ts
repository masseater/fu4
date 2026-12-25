import { Option, Result, pipe } from "effect";

import {
  isChecked,
  runnerShell,
  sanitize,
  shellOf,
  shown,
  stepShell,
  unsanitized,
} from "#/check-workflows/shellcheck.ts";
import type { Shells } from "#/check-workflows/shellcheck.ts";
import { stepRule } from "#/check-workflows/step-rule.ts";
import { runOf } from "#/check-workflows/step.ts";
import { noop } from "#/check-workflows/workflow-rule.ts";
import type { Visitor } from "#/check-workflows/workflow-rule.ts";
import { INPUT_KIND, SCRIPT_LANGUAGE } from "#/fu4.ts";
import type { Position, Rule, RuleContext } from "#/fu4.ts";
import { checkShell, parseableScript } from "#/shell/index.ts";
import type { Finding } from "#/shell/index.ts";
import type { Step } from "#/workflow/index.ts";
import type { Text } from "#/yaml/index.ts";
import { positionIn } from "#/yamlpath/index.ts";

const checkedRun =
  (shells: Readonly<Shells>) =>
  (step: Step): Option.Option<readonly [Text, Position]> =>
    pipe(
      runOf(step),
      Option.filter((run) => isChecked(stepShell(shells)(run))),
      Option.flatMap((run) =>
        Option.all([Option.fromNullishOr(run.run), Option.fromNullishOr(run.runPosition)]),
      ),
    );

/** @hime5 fu4-rules.check-shellcheck.script */
interface Script {
  readonly context: RuleContext;
  readonly script: Text;
  readonly at: Position;
}

const placeIn =
  ({ context, script }: Script) =>
  (offset: number): Position =>
    positionIn(context.source)(script, unsanitized(script.value)(offset));

const placeOf =
  (found: Script) =>
  ({ start }: Finding): Position => {
    if (found.context.kind === INPUT_KIND.action) {
      return placeIn(found)(start);
    }
    return found.at;
  };

/** @hime5 fu4-rules.check-shellcheck.rule */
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
        for (const [script, at] of Option.toArray(checkedRun(shells)(step))) {
          const found = { context, script, at };
          const parseable = parseableScript(sanitize(script.value));
          Result.match(checkShell(context.parseScript(SCRIPT_LANGUAGE.bash, parseable)), {
            onFailure: ({ start, reason }) => {
              fail(placeIn(found)(start), `this script cannot be read as bash: ${reason}`);
            },
            onSuccess: (findings) => {
              for (const finding of findings) {
                fail(placeOf(found)(finding), shown(finding));
              }
            },
          });
        }
      },
    };
  },
});

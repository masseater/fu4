import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Step } from "@r_masseater/fu4-workflow-model/model";
import { positionIn } from "@r_masseater/fu4-workflow-model/places";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { noop, runOf, stepRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Record as Rec, pipe } from "effect";

import { deprecatedCommandsIn } from "#/deprecated-commands/index.ts";

/** @hime5 fu4-actionlint-rules.workflow-rules.alternatives */
const ALTERNATIVES: Readonly<Record<string, string>> = {
  "set-output": 'echo "{name}={value}" >> $GITHUB_OUTPUT',
  "save-state": 'echo "{name}={value}" >> $GITHUB_STATE',
  "set-env": 'echo "{name}={value}" >> $GITHUB_ENV',
};

/** @hime5 fu4-actionlint-rules.workflow-rules.path-alternative */
const PATH_ALTERNATIVE = 'echo "{path}" >> $GITHUB_PATH';

const scriptOf = (step: Step): readonly Text[] =>
  pipe(
    runOf(step),
    Option.flatMap((run) => Option.fromNullishOr(run.run)),
    Option.toArray,
  );

/** @hime5 fu4-actionlint-rules.workflow-rules.rule */
export const deprecatedCommands: Rule = stepRule({
  description: "Reports workflow commands GitHub removed, such as set-output",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-deprecated-workflow-commands",
  visitor: (fail, { source }): Visitor => ({
    ...noop(),
    step: (step): void => {
      for (const script of scriptOf(step)) {
        for (const { command, offset } of deprecatedCommandsIn(script.value)) {
          const alternative = Option.getOrElse(
            Rec.get(ALTERNATIVES, command),
            () => PATH_ALTERNATIVE,
          );
          fail(
            { ...positionIn(source)(script, offset), within: script },
            `workflow command ${quote(command)} was deprecated. use \`${alternative}\` instead: https://docs.github.com/en/actions/using-workflows/workflow-commands-for-github-actions`,
          );
        }
      }
    },
  }),
});

import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule, Source } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { positionIn } from "@r_masseater/fu4-workflow-model/places";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findingRule, runOf } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import type { Step } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import { deprecatedCommandsIn } from "./deprecated-commands/index.ts";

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

const checkScript =
  (source: Source): Check<Text> =>
  (script) =>
    pipe(
      deprecatedCommandsIn(script.value),
      Arr.map(({ command, offset }) => ({
        at: { ...positionIn(source)(script, offset), within: script },
        message: `workflow command ${quote(command)} was deprecated. use \`${Option.getOrElse(Rec.get(ALTERNATIVES, command), () => PATH_ALTERNATIVE)}\` instead: https://docs.github.com/en/actions/using-workflows/workflow-commands-for-github-actions`,
      })),
    );

/** @hime5 fu4-actionlint-rules.workflow-rules.rule */
export const deprecatedCommands: Rule = findingRule({
  description: "Reports workflow commands GitHub removed, such as set-output",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-deprecated-workflow-commands",
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  checks: ({ source }) => ({
    step: (step) => pipe(scriptOf(step), Arr.flatMap(checkScript(source))),
  }),
});

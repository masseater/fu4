import { Option } from "effect";

import { checkLocal } from "#/check-workflows/action-local.ts";
import type { LocalActionEnv } from "#/check-workflows/action-local.ts";
import { checkDocker, checkRepo, isDocker } from "#/check-workflows/action-remote.ts";
import { actionOf } from "#/check-workflows/step.ts";
import { noop, workflowRule } from "#/check-workflows/workflow-rule.ts";
import type { Visitor } from "#/check-workflows/workflow-rule.ts";
import type { Rule } from "#/fu4.ts";
import { isSelfReferenceWithRef, localPath, selfReferenceError } from "#/uses/index.ts";
import { containsExpression } from "#/workflow/index.ts";
import type { ExecAction } from "#/workflow/index.ts";
import type { Text } from "#/yaml/index.ts";

const checkUses = (env: LocalActionEnv, uses: Text, exec: ExecAction): void => {
  const spec = uses.value;
  if (isSelfReferenceWithRef(spec)) {
    env.fail(uses, selfReferenceError(spec));
  } else if (Option.isSome(localPath(spec))) {
    checkLocal(env)(uses, exec);
  } else if (isDocker(spec)) {
    checkDocker({ fail: env.fail, uses });
  } else {
    checkRepo({ fail: env.fail, uses })(exec);
  }
};

const usesOf = (exec: ExecAction): Option.Option<Text> =>
  Option.filter(Option.fromNullishOr(exec.uses), (found) => !containsExpression(found.value));

/** @hime5 fu4-rules.check-action.rule */
export const action: Rule = workflowRule({
  readsOtherFiles: true,
  description: "Reports malformed uses, unknown action inputs and invalid local action metadata",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-popular-action-inputs",
  visitor: (fail, context): Visitor => ({
    ...noop(),
    step: (step): void => {
      for (const exec of Option.toArray(actionOf(step))) {
        for (const uses of Option.toArray(usesOf(exec))) {
          checkUses({ fail, project: context.project }, uses, exec);
        }
      }
    },
  }),
});

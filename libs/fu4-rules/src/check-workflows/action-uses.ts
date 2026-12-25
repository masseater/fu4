import { Option } from "effect";

import type { ActionMetadata } from "#/action/index.ts";
import type { Lookup } from "#/pinned/index.ts";
import { isSelfReferenceWithRef, localPath, selfReferenceError } from "#/uses/index.ts";
import { containsExpression } from "#/workflow/index.ts";
import type { ExecAction, Step } from "#/workflow/index.ts";
import type { Text } from "#/yaml/index.ts";

import { checkLocal } from "./action-local.ts";
import type { LocalActionEnv } from "./action-local.ts";
import { checkDocker, checkRepo, isDocker } from "./action-remote.ts";
import { actionOf } from "./step.ts";

/** @hime5 fu4-rules.action-uses.env */
export interface ActionEnv extends LocalActionEnv {
  readonly actions: Lookup<ActionMetadata>;
}

const checkUses = (env: ActionEnv, uses: Text, exec: ExecAction): void => {
  const spec = uses.value;
  if (isSelfReferenceWithRef(spec)) {
    env.fail(uses, selfReferenceError(spec));
  } else if (Option.isSome(localPath(spec))) {
    checkLocal(env)(uses, exec);
  } else if (isDocker(spec)) {
    checkDocker({ fail: env.fail, uses });
  } else {
    checkRepo({ fail: env.fail, uses }, env.actions)(exec);
  }
};

const usesOf = (exec: ExecAction): Option.Option<Text> =>
  Option.filter(Option.fromNullishOr(exec.uses), (found) => !containsExpression(found.value));

export const checkAction =
  (env: ActionEnv) =>
  (step: Step): void => {
    for (const exec of Option.toArray(actionOf(step))) {
      for (const uses of Option.toArray(usesOf(exec))) {
        checkUses(env, uses, exec);
      }
    }
  };

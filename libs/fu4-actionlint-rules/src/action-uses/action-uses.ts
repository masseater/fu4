import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { ExecAction, Step } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { localPath, selfReferenceProblem } from "@r_masseater/fu4-workflow-model/uses";
import { actionOf } from "@r_masseater/fu4-workflow-model/visiting";
import { Option } from "effect";

import type { CalleeEnv } from "#/callees/index.ts";

import { checkLocal } from "./action-local.ts";
import { checkDocker, checkRepo, isDocker } from "./action-remote.ts";

const checkUses = (env: CalleeEnv<ActionMetadata>, uses: Text, exec: ExecAction): void => {
  const spec = uses.value;
  const selfReference = selfReferenceProblem(spec);
  if (Option.isSome(selfReference)) {
    env.fail(uses, selfReference.value);
  } else if (Option.isSome(localPath(spec))) {
    checkLocal(env)(uses, exec);
  } else if (isDocker(spec)) {
    checkDocker({ fail: env.fail, uses });
  } else {
    checkRepo({ fail: env.fail, uses }, env.remote)(exec);
  }
};

const usesOf = (exec: ExecAction): Option.Option<Text> =>
  Option.filter(Option.fromNullishOr(exec.uses), (found) => !containsExpression(found.value));

export const checkAction =
  (env: CalleeEnv<ActionMetadata>) =>
  (step: Step): void => {
    for (const exec of Option.toArray(actionOf(step))) {
      for (const uses of Option.toArray(usesOf(exec))) {
        checkUses(env, uses, exec);
      }
    }
  };

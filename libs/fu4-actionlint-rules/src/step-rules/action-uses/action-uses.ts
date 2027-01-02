import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { localPath, selfReferenceProblem } from "@r_masseater/fu4-workflow-model/uses";
import { actionOf } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { ExecAction, Step } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe } from "effect";

import type { CalleeEnv } from "#/callees/index.ts";

import { checkLocal } from "./action-local.ts";
import { checkDocker, checkRepo, isDocker } from "./action-remote.ts";

const checkUses =
  (env: CalleeEnv<ActionMetadata>, exec: ExecAction): Check<Text> =>
  (uses) => {
    const spec = uses.value;
    const selfReference = selfReferenceProblem(spec);
    if (Option.isSome(selfReference)) {
      return [{ at: uses, message: selfReference.value }];
    }
    if (Option.isSome(localPath(spec))) {
      return checkLocal(env)(uses, exec);
    }
    if (isDocker(spec)) {
      return checkDocker(uses);
    }
    return checkRepo(env.remote)(uses, exec);
  };

const usesOf = (exec: ExecAction): Option.Option<Text> =>
  Option.filter(Option.fromNullishOr(exec.uses), (found) => !containsExpression(found.value));

export const checkAction =
  (env: CalleeEnv<ActionMetadata>) =>
  (step: Step): readonly Finding[] =>
    pipe(
      Option.toArray(actionOf(step)),
      Arr.flatMap((exec) => pipe(Option.toArray(usesOf(exec)), Arr.flatMap(checkUses(env, exec)))),
    );

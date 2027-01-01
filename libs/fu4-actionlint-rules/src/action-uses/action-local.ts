import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { findAction } from "@r_masseater/fu4-workflow-model/action";
import type { ExecAction } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Result } from "effect";

import { checkInputs } from "./action-inputs.ts";
import { checkMetadata } from "./action-metadata.ts";

/** @hime5 fu4-actionlint-rules.action-uses.local-action-env */
export interface LocalActionEnv {
  readonly fail: Fail;
  readonly project: Project;
}

export const checkLocal =
  (env: LocalActionEnv) =>
  (uses: Text, exec: ExecAction): void => {
    for (const found of Option.toArray(findAction(env.project)(uses.value))) {
      if (Result.isFailure(found)) {
        env.fail(uses, found.failure);
      } else {
        const action = found.success;
        if (!action.cached) {
          checkMetadata({ fail: env.fail, project: env.project, action, uses });
        }
        const describe = `${quote(action.metadata.name)} defined at ${quote(uses.value)}`;
        checkInputs({ fail: env.fail, uses, describe })(action.metadata, exec);
      }
    }
  };

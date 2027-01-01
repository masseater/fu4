import { quote } from "@r_masseater/fu4-rule-kit/text";
import { findAction } from "@r_masseater/fu4-workflow-model/action";
import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import type { ExecAction } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Option, Result } from "effect";

import type { CalleeEnv } from "#/callees/index.ts";

import { checkInputs } from "./action-inputs.ts";
import { checkMetadata } from "./action-metadata.ts";

export const checkLocal =
  (env: CalleeEnv<ActionMetadata>) =>
  (uses: Text, exec: ExecAction): void => {
    const once = env.once(uses.value);
    for (const found of Option.toArray(findAction(env.project)(uses.value))) {
      if (Result.isSuccess(found)) {
        const action = found.success;
        once(() => {
          checkMetadata({ fail: env.fail, action, uses });
        });
        const describe = `${quote(action.metadata.name)} defined at ${quote(uses.value)}`;
        checkInputs({ fail: env.fail, uses, describe })(action.metadata, exec);
      } else {
        once(() => {
          env.fail(uses, found.failure);
        });
      }
    }
  };

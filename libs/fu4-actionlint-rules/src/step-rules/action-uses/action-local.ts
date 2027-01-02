import { quote } from "@r_masseater/fu4-rule-kit/text";
import { findAction } from "@r_masseater/fu4-workflow-model/action";
import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { ExecAction } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Result } from "effect";

import type { CalleeEnv } from "#/callees/index.ts";

import { checkInputs } from "./action-inputs.ts";
import { checkMetadata } from "./action-metadata.ts";

export const checkLocal =
  (env: CalleeEnv<ActionMetadata>) =>
  (uses: Text, exec: ExecAction): readonly Finding[] => {
    const once = env.once(uses.value);
    return pipe(
      findAction(env.project)(uses.value),
      Option.toArray,
      Arr.flatMap(
        Result.match({
          onFailure: (message) => once(() => [{ at: uses, message }]),
          onSuccess: (action) => [
            ...once(() => checkMetadata({ action, uses })),
            ...checkInputs({
              uses,
              describe: `${quote(action.metadata.name)} defined at ${quote(uses.value)}`,
            })(action.metadata, exec),
          ],
        }),
      ),
    );
  };

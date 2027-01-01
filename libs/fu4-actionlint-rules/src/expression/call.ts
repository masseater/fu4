import type { WorkflowCall } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { CallInput } from "@r_masseater/fu4-workflow-model/reusable";
import { Option, Record as Rec, Result, pipe } from "effect";

import { checkCallInputs } from "./call-input.ts";
import type { ExprEnv } from "./env.ts";
import { checkString } from "./strings.ts";
import type { Maybe } from "./strings.ts";

const inputsOf = (env: ExprEnv, uses: Text): Readonly<Record<string, CallInput>> =>
  Option.match(env.callees.workflow(uses.value), {
    onNone: () => ({}),
    onSome: (result) =>
      Result.match(result, {
        onFailure: (message) => {
          env.fail(uses, message);
          return {};
        },
        onSuccess: (metadata) => metadata.inputs,
      }),
  });

const usesOf = (call: WorkflowCall): Option.Option<readonly [WorkflowCall, Text]> =>
  pipe(
    Option.fromNullishOr(call.uses),
    Option.map((uses) => [call, uses] as const),
  );

export const checkCall =
  (env: ExprEnv) =>
  (found: Maybe<WorkflowCall>): void => {
    const call = pipe(Option.fromNullishOr(found), Option.flatMap(usesOf));
    for (const [each, uses] of Option.toArray(call)) {
      checkString(env)(uses, "");
      const declared = inputsOf(env, uses);
      checkCallInputs({ env, uses, declared })(each);
      for (const secret of Rec.values(each.secrets)) {
        checkString(env)(secret.value, "jobs.<job_id>.secrets.<secret_id>");
      }
    }
  };

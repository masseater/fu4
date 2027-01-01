import type { WorkflowCall } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { CallInput } from "@r_masseater/fu4-workflow-model/reusable";
import { given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import { checkCallInputs } from "./call-input.ts";
import type { ExprEnv } from "./env.ts";
import { checkString } from "./strings.ts";

const inputsOf = (env: ExprEnv, uses: Text): Readonly<Record<string, CallInput>> =>
  Option.match(env.callees.workflow(uses.value), {
    onNone: () => ({}),
    onSome: ({ inputs }) => inputs,
  });

const checkTo =
  (env: ExprEnv, call: WorkflowCall): Check<Text> =>
  (uses) => [
    ...checkString(env)(uses, ""),
    ...checkCallInputs({ env, uses, declared: inputsOf(env, uses) })(call),
    ...pipe(
      Rec.values(call.secrets),
      Arr.flatMap((secret) => checkString(env)(secret.value, "jobs.<job_id>.secrets.<secret_id>")),
    ),
  ];

export const checkCall = (env: ExprEnv): Check<WorkflowCall | undefined> =>
  given((call: WorkflowCall) => given(checkTo(env, call))(call.uses));

import { strict, STRING_EXPR } from "@r_masseater/fu4-expression-checker/value-types";
import type { ObjectType } from "@r_masseater/fu4-expression-checker/value-types";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type {
  CallEventOutput,
  WorkflowCallEvent,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import { checkString, checkStrings, sound } from "#/expression/expression-text/index.ts";
import type { Checked, ExprEnv, Maybe } from "#/expression/expression-text/index.ts";

import { checkCallDefault } from "./call-default.ts";
import { callType } from "./call-input.ts";
import { withEventVars } from "./event-vars.ts";
import type { EventVars } from "./event-vars.ts";

const checkCallInputs = (
  env: ExprEnv,
  call: WorkflowCallEvent,
  current: EventVars,
): Checked<ObjectType> =>
  Arr.reduce(call.inputs, sound<ObjectType>(strict()), ({ value: inputs, findings }, input) => {
    const scoped = withEventVars(env)({ ...current, inputs: Option.some(inputs) });
    return {
      value: strict(Rec.set(inputs.props, input.id, callType(input))),
      findings: [
        ...findings,
        ...checkString(scoped)(input.description, ""),
        ...checkCallDefault(scoped, input),
      ],
    };
  });

const secretsOf = (call: WorkflowCallEvent): Option.Option<ObjectType> =>
  pipe(
    Option.fromNullishOr(call.secrets),
    Option.map((declared) =>
      strict(
        pipe(
          declared,
          Rec.map(() => STRING_EXPR),
        ),
      ),
    ),
  );

const descriptionsIn = (
  described: Readonly<Record<string, Pick<CallEventOutput, "description">>>,
): readonly Maybe<Text>[] =>
  pipe(
    Rec.values(described),
    Arr.map(({ description }) => description),
  );

export const checkCallEvent = (
  env: ExprEnv,
  call: WorkflowCallEvent,
  current: EventVars,
): Checked<EventVars> => {
  const { value, findings } = checkCallInputs(env, call, current);
  const inputs = Option.some(value);
  const secrets = secretsOf(call);
  const inSecrets = withEventVars(env)({ ...current, inputs });
  const inOutputs = withEventVars(env)({ ...current, inputs, secrets });
  return {
    value: { ...current, inputs, secrets: Option.orElse(secrets, () => current.secrets) },
    findings: [
      ...findings,
      ...checkStrings(inSecrets)(descriptionsIn(call.secrets ?? {}), ""),
      ...checkStrings(inOutputs)(descriptionsIn(call.outputs), ""),
    ],
  };
};

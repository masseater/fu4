import { describe } from "@r_masseater/fu4-expression-checker/types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/types";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { CallEventInput } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import { callType } from "./call-input.ts";
import { expecting } from "./checked.ts";
import type { ExprEnv } from "./env.ts";
import { assignedString } from "./strings.ts";

/** @hime5 fu4-actionlint-rules.expression.expected-default-types */
const EXPECTED: Readonly<Record<string, ExprType["kind"]>> = { boolean: "bool", number: "number" };

const expectDefault =
  (input: CallEventInput, value: Text): Check<ExprType> =>
  (type) =>
    pipe(
      Option.toArray(Rec.get(EXPECTED, input.kind)),
      Arr.filter(() => type.kind !== "any" && type.kind !== callType(input).kind),
      Arr.map((name) => ({
        at: value,
        message: `type of input ${quote(input.name.value)} must be ${name} but found type ${describe(type)}`,
      })),
    );

export const checkCallDefault = (env: ExprEnv, input: CallEventInput): readonly Finding[] =>
  given((value: Text) =>
    pipe(
      assignedString(env)(value, "on.workflow_call.inputs.<inputs_id>.default"),
      expecting(expectDefault(input, value)),
    ),
  )(input.default);

import { ANY, strict, STRING_EXPR } from "@r_masseater/fu4-expression-checker/value-types";
import type { ObjectType } from "@r_masseater/fu4-expression-checker/value-types";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import type { Step } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Option, Record as Rec, String as Str, pipe } from "effect";

import type { ExprEnv } from "#/expression/expression-text/index.ts";
import { checkString } from "#/expression/expression-text/index.ts";
import { actionOutputsOf } from "#/expression/outputs.ts";

import { usesOf } from "./step-uses.ts";

const baseOf = (steps: ObjectType, id: Text): ObjectType => {
  if (containsExpression(id.value)) {
    return { ...steps, mapped: Option.some(ANY) };
  }
  return steps;
};

export const checkId = (env: ExprEnv): Check<Text | undefined> =>
  given((id: Text) => checkString(env)(id, ""));

const withStep =
  (env: ExprEnv, id: Text, uses: Option.Option<Text>) =>
  (steps: ObjectType): ObjectType => {
    const base = baseOf(steps, id);
    const outputs = actionOutputsOf(env)(uses);
    return {
      ...base,
      props: Rec.set(
        base.props,
        Str.toLowerCase(id.value),
        strict({ outputs, conclusion: STRING_EXPR, outcome: STRING_EXPR }),
      ),
    };
  };

export const recordStep =
  (env: ExprEnv, step: Step) =>
  (steps: Option.Option<ObjectType>): Option.Option<ObjectType> =>
    Option.match(Option.fromNullishOr(step.id), {
      onNone: () => steps,
      onSome: (id) => {
        const recorded = withStep(env, id, usesOf(step));
        return pipe(steps, Option.map(recorded));
      },
    });

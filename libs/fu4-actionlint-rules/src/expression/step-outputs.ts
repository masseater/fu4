import { ANY, STRING, strict } from "@r_masseater/fu4-expression-checker/types";
import type { ObjectType } from "@r_masseater/fu4-expression-checker/types";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Step } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Option, Record as Rec, String as Str, pipe } from "effect";

import type { ExprEnv } from "./env.ts";
import { actionOutputsOf } from "./outputs.ts";
import { checkString } from "./strings.ts";

const baseOf = (steps: ObjectType, id: Text): ObjectType => {
  if (containsExpression(id.value)) {
    return { ...steps, mapped: Option.some(ANY) };
  }
  return steps;
};

const checkId = (env: ExprEnv, id: Option.Option<Text>): void => {
  const dynamic = pipe(
    id,
    Option.filter((found) => containsExpression(found.value)),
  );
  for (const text of Option.toArray(dynamic)) {
    checkString(env)(text, "");
  }
};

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
        strict({ outputs, conclusion: STRING, outcome: STRING }),
      ),
    };
  };

export const recordStep =
  (env: ExprEnv) =>
  (step: Step, uses: Option.Option<Text>) =>
  (steps: Option.Option<ObjectType>): Option.Option<ObjectType> => {
    const id = Option.fromNullishOr(step.id);
    checkId(env, id);
    return Option.match(id, {
      onNone: () => steps,
      onSome: (found) => pipe(steps, Option.map(withStep(env, found, uses))),
    });
  };

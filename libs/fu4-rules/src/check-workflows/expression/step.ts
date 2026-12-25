import { Option, Record as Rec, String as Str, pipe } from "effect";

import { ANY, STRING, strict } from "#/expression/index.ts";
import type { ObjectType } from "#/expression/index.ts";
import { containsExpression } from "#/workflow/index.ts";
import type { ExecAction, Step } from "#/workflow/index.ts";
import type { Text } from "#/yaml/index.ts";

import type { ExprEnv } from "./env.ts";
import { GITHUB_SCRIPT, actionOutputsOf } from "./outputs.ts";
import type { Key } from "./scan.ts";
import { checkEnv, checkIf } from "./sections.ts";
import type { StepKeys } from "./step-keys.ts";
import { checkBool, checkNumber, checkScript, checkString } from "./strings.ts";

/** @hime5 fu4-rules.step.step-scope */
export interface StepScope {
  readonly env: ExprEnv;
  readonly keys: StepKeys;
}

const checkAction = (env: ExprEnv, action: ExecAction, given: Key): Option.Option<Text> => {
  const uses = Option.fromNullishOr(action.uses);
  checkString(env)(action.uses, "");
  const script = Option.exists(uses, (found) => Str.startsWith(GITHUB_SCRIPT)(found.value));
  for (const [id, input] of Rec.toEntries(action.inputs ?? {})) {
    if (script && id === "script") {
      checkScript(env)(input.value, given);
    } else {
      checkString(env)(input.value, given);
    }
  }
  checkString(env)(action.entrypoint, given);
  checkString(env)(action.args, given);
  return uses;
};

const checkExec = ({ env, keys }: StepScope, step: Step): Option.Option<Text> => {
  const exec = Option.fromNullishOr(step.exec);
  if (Option.isNone(exec)) {
    return Option.none();
  }
  if (exec.value.type === "action") {
    return checkAction(env, exec.value, keys.with);
  }
  checkScript(env)(exec.value.run, keys.run);
  checkString(env)(exec.value.shell, keys.shell);
  checkString(env)(exec.value.workingDirectory, keys.workingDirectory);
  return Option.none();
};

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

const checkStepRuntime = ({ env, keys }: StepScope, step: Step): void => {
  checkEnv(env)(step.env, keys.env);
  checkBool(env)(step.continueOnError, keys.continueOnError);
  checkNumber(env)(step.timeoutMinutes, "float number value", keys.timeoutMinutes);
};

export const checkStep =
  (scope: StepScope) =>
  (step: Step, steps: Option.Option<ObjectType>): Option.Option<ObjectType> => {
    const { env, keys } = scope;
    checkString(env)(step.name, keys.name);
    checkIf(env)(step.condition, keys.condition);
    const uses = checkExec(scope, step);
    checkStepRuntime(scope, step);
    const id = Option.fromNullishOr(step.id);
    checkId(env, id);
    return Option.match(id, {
      onNone: () => steps,
      onSome: (found) => pipe(steps, Option.map(withStep(env, found, uses))),
    });
  };

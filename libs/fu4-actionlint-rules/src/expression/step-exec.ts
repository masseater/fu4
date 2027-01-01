import type { ExecAction, ExecRun, Step } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { actionOf, given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Record as Rec, String as Str } from "effect";

import type { ExprEnv, Key } from "./env.ts";
import { GITHUB_SCRIPT } from "./outputs.ts";
import type { StepKeys } from "./step-keys.ts";
import { checkScript, checkString, checkStrings } from "./strings.ts";

/** @hime5 fu4-actionlint-rules.expression.step-scope */
export interface StepScope {
  readonly env: ExprEnv;
  readonly keys: StepKeys;
}

const checkInputs = (env: ExprEnv, action: ExecAction, key: Key): readonly Finding[] => {
  const isScript = pipe(
    Option.fromNullishOr(action.uses),
    Option.exists(({ value }) => Str.startsWith(GITHUB_SCRIPT)(value)),
  );
  return pipe(
    Rec.toEntries(action.inputs ?? {}),
    Arr.flatMap(([id, { value }]) => {
      if (isScript && id === "script") {
        return checkScript(env)(value, key);
      }
      return checkString(env)(value, key);
    }),
  );
};

const checkAction = (env: ExprEnv, action: ExecAction, key: Key): readonly Finding[] => [
  ...checkString(env)(action.uses, ""),
  ...checkInputs(env, action, key),
  ...checkStrings(env)([action.entrypoint, action.args], key),
];

const checkRun = ({ env, keys }: StepScope, exec: ExecRun): readonly Finding[] => [
  ...checkScript(env)(exec.run, keys.run),
  ...checkString(env)(exec.shell, keys.shell),
  ...checkString(env)(exec.workingDirectory, keys.workingDirectory),
];

export const checkExec = (scope: StepScope, step: Step): readonly Finding[] =>
  given((exec: NonNullable<Step["exec"]>) => {
    if (exec.type === "action") {
      return checkAction(scope.env, exec, scope.keys.with);
    }
    return checkRun(scope, exec);
  })(step.exec);

export const usesOf = (step: Step): Option.Option<Text> =>
  pipe(
    actionOf(step),
    Option.flatMap(({ uses }) => Option.fromNullishOr(uses)),
  );

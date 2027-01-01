import type { ExecAction, Step } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Option, Record as Rec, String as Str } from "effect";

import type { ExprEnv } from "./env.ts";
import { GITHUB_SCRIPT } from "./outputs.ts";
import type { Key } from "./scan.ts";
import type { StepKeys } from "./step-keys.ts";
import { checkScript, checkString } from "./strings.ts";

/** @hime5 fu4-actionlint-rules.expression.step-scope */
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

export const checkExec = ({ env, keys }: StepScope, step: Step): Option.Option<Text> => {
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

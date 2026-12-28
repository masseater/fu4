import type { Callees } from "#/check-workflows/callees.ts";
import { settingsOf } from "#/check-workflows/settings.ts";
import type { Fail } from "#/check-workflows/workflow-rule.ts";
import { INPUT_KIND } from "#/fu4.ts";
import type { RuleContext } from "#/fu4.ts";

import type { Vars } from "./env.ts";
import { locateIn } from "./locate.ts";
import { COMPOSITE_STEP, JOB_STEP } from "./step-keys.ts";
import type { StepKeys } from "./step-keys.ts";
import type { StepScope } from "./step.ts";

/** @hime5 fu4-rules.scope.target */
export interface Target {
  readonly fail: Fail;
  readonly context: RuleContext;
  readonly callees: Callees;
}

const keysFor = ({ kind }: RuleContext): StepKeys => {
  if (kind === INPUT_KIND.action) {
    return COMPOSITE_STEP;
  }
  return JOB_STEP;
};

export const scopeOf = ({ fail, context, callees }: Target, vars: () => Vars): StepScope => {
  const { configVariables: configVars } = settingsOf(context);
  const locate = locateIn(context.source);
  return { keys: keysFor(context), env: { fail, locate, configVars, callees, vars } };
};

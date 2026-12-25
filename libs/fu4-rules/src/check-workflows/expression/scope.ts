import type { Callees } from "#/check-workflows/callees.ts";
import { settingsOf } from "#/check-workflows/settings.ts";
import type { Fail } from "#/check-workflows/workflow-rule.ts";
import { INPUT_KIND } from "#/fu4.ts";
import type { RuleContext } from "#/fu4.ts";

import type { Vars } from "./env.ts";
import { countedInJob, exactIn } from "./locate.ts";
import type { Locate } from "./locate.ts";
import { COMPOSITE_STEP, JOB_STEP } from "./step-keys.ts";
import type { StepScope } from "./step.ts";

/** @hime5 fu4-rules.scope.target */
export interface Target {
  readonly fail: Fail;
  readonly context: RuleContext;
  readonly callees: Callees;
}

/** @hime5 fu4-rules.scope.dialect */
interface Dialect extends Pick<StepScope, "keys"> {
  readonly locate: Locate;
}

const dialectOf = ({ kind, source }: RuleContext): Dialect => {
  if (kind === INPUT_KIND.action) {
    return { keys: COMPOSITE_STEP, locate: exactIn(source) };
  }
  return { keys: JOB_STEP, locate: countedInJob };
};

export const scopeOf = ({ fail, context, callees }: Target, vars: () => Vars): StepScope => {
  const { keys, locate } = dialectOf(context);
  const { configVariables: configVars } = settingsOf(context);
  return { keys, env: { fail, locate, configVars, callees, vars } };
};

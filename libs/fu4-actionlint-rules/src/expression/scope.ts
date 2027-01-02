import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";

import type { Callees } from "#/callees/index.ts";
import { settingsOf } from "#/settings/index.ts";

import { locateIn } from "./expression-text/index.ts";
import type { StepKeys, StepScope } from "./step-checks/index.ts";
import { COMPOSITE_STEP, JOB_STEP } from "./step-checks/index.ts";

/** @hime5 fu4-actionlint-rules.expression.target */
export interface Target {
  readonly context: RuleContext;
  readonly callees: Callees;
}

const keysFor = ({ kind }: RuleContext): StepKeys => {
  if (kind === INPUT_KIND.action) {
    return COMPOSITE_STEP;
  }
  return JOB_STEP;
};

export const scopeOf = ({ context, callees }: Target, types: () => ContextTypes): StepScope => {
  const { configVariables: configVars } = settingsOf(context);
  const locate = locateIn(context.source);
  return { keys: keysFor(context), env: { locate, configVars, callees, types } };
};

import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";

import type { Callees } from "#/callees/index.ts";
import { settingsOf } from "#/settings/index.ts";

import { locateIn } from "./locate.ts";
import type { StepScope } from "./step-exec.ts";
import { COMPOSITE_STEP, JOB_STEP } from "./step-keys.ts";
import type { StepKeys } from "./step-keys.ts";

/** @hime5 fu4-actionlint-rules.expression.target */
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

export const scopeOf = (
  { fail, context, callees }: Target,
  types: () => ContextTypes,
): StepScope => {
  const { configVariables: configVars } = settingsOf(context);
  const locate = locateIn(context.source);
  return { keys: keysFor(context), env: { fail, locate, configVars, callees, types } };
};

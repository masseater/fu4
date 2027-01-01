import type { Rule } from "@r_masseater/fu4-rule-kit/engine";

import { action } from "./action.ts";
import { shellcheck } from "./shellcheck.ts";

/** @hime5 fu4-actionlint-rules.step-rules.rules */
export const STEP_RULES: Readonly<Record<string, Rule>> = {
  action,
  shellcheck,
};

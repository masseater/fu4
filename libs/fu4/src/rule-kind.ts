import { isNativeRule } from "@r_masseater/vpa-lintframe";
import type { ActiveRule, NativeRule } from "@r_masseater/vpa-lintframe";

import type { Rule } from "#/config/index.ts";

/** @stability experimental */
export const isTypeScript = (active: ActiveRule<Rule | NativeRule>): active is ActiveRule<Rule> =>
  !isNativeRule(active.rule);

/** @stability experimental */
export const isNative = (active: ActiveRule<Rule | NativeRule>): active is ActiveRule<NativeRule> =>
  isNativeRule(active.rule);

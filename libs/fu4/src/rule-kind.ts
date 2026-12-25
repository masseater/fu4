import { isNativeRule } from "@r_masseater/vpa-lintframe";
import type { defineLinter } from "@r_masseater/vpa-lintframe";
import type { checkNative } from "@r_masseater/vpa-lintframe/addon";
import type { Effect } from "effect";

import type { Rule } from "#/config/index.ts";

type ActiveRule<Given> = Omit<
  Effect.Success<ReturnType<ReturnType<typeof defineLinter>["resolve"]>>[number],
  "rule"
> &
  Readonly<{ rule: Given }>;

type NativeRule = Parameters<ReturnType<typeof checkNative>>[0][number]["rule"];

/** @stability experimental */
export const isTypeScript = (active: ActiveRule<Rule | NativeRule>): active is ActiveRule<Rule> =>
  !isNativeRule(active.rule);

/** @stability experimental */
export const isNative = (active: ActiveRule<Rule | NativeRule>): active is ActiveRule<NativeRule> =>
  isNativeRule(active.rule);

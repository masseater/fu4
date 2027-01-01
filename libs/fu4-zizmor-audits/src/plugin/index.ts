import { definePlugin } from "@r_masseater/fu4-rule-kit/engine";
import type { Plugin, RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { strictRules } from "@r_masseater/fu4-rule-kit/plugin-settings";
import { Array as Arr, Option, Record as Rec, Result, pipe } from "effect";

import { settingsOf } from "#/config/index.ts";
import type { ZizmorOptions } from "#/config/index.ts";
import { AUDITS } from "#/rules/index.ts";

import { auditRule } from "./rule.ts";

/** @hime5 fu4-zizmor-audits.plugin.settings-reader */
const readSettings = settingsOf(
  pipe(
    AUDITS,
    Arr.map((audit) => audit.ident),
  ),
);

/** @hime5 fu4-zizmor-audits.plugin.rules */
const rules = pipe(
  Rec.fromIterableWith(AUDITS, (audit) => [audit.ident, auditRule(readSettings)(audit)]),
  strictRules(readSettings),
);

/** @hime5 fu4-zizmor-audits.plugin.zizmor-plugin */
const zizmorPlugin: Plugin = definePlugin({ rules });

const reportingWith = (settings: RuleContext["settings"]): Plugin["rules"] => {
  if (Result.isFailure(readSettings(settings))) {
    return rules;
  }
  return pipe(
    rules,
    Rec.filter(({ needs = Option.none }) => Option.isNone(needs(settings))),
  );
};

/** @hime5 fu4-zizmor-audits.plugin.zizmor-with-settings */
interface ZizmorWithSettings {
  readonly plugin: Plugin;
  readonly reporting: readonly string[];
}

export const zizmorWith = (settings: ZizmorOptions): ZizmorWithSettings => ({
  plugin: zizmorPlugin,
  reporting: Rec.keys(reportingWith({ zizmor: settings })),
});

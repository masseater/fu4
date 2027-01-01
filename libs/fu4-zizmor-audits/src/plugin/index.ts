import { definePlugin } from "@r_masseater/fu4";
import type { Plugin } from "@r_masseater/fu4-rule-kit/engine";
import { strictRules } from "@r_masseater/fu4-rule-kit/plugin-settings";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import type { AnyAudit } from "#/auditing/index.ts";
import { settingsOf } from "#/config/index.ts";
import type { ZizmorOptions } from "#/config/index.ts";

import { AUDITS } from "./audits.ts";
import { auditRule } from "./rule.ts";

const rulesOf = (audits: readonly AnyAudit[]): Plugin["rules"] => {
  const read = settingsOf(
    pipe(
      audits,
      Arr.map((audit) => audit.ident),
    ),
  );
  const ruleOf = auditRule(read);
  return strictRules(read)(Rec.fromIterableWith(audits, (audit) => [audit.ident, ruleOf(audit)]));
};

/** @hime5 fu4-zizmor-audits.plugin.zizmor-plugin */
const zizmorPlugin: Plugin = definePlugin({ rules: rulesOf(AUDITS) });

/** @hime5 fu4-zizmor-audits.plugin.asks-for-comments */
const ASKS_FOR_COMMENTS = "undocumented-permissions";

const reports =
  (settings: ZizmorOptions) =>
  ({ needs = Option.none }: Plugin["rules"][string], name: string): boolean =>
    name !== ASKS_FOR_COMMENTS && Option.isNone(needs({ zizmor: settings }));

/** @hime5 fu4-zizmor-audits.plugin.zizmor-with-settings */
interface ZizmorWithSettings {
  readonly plugin: Plugin;
  readonly reporting: readonly string[];
}

export const zizmorWith = (settings: ZizmorOptions): ZizmorWithSettings => ({
  plugin: zizmorPlugin,
  reporting: pipe(zizmorPlugin.rules, Rec.filter(reports(settings)), Rec.keys),
});

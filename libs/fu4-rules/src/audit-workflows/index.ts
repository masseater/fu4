import { Array as Arr, Record as Rec, pipe } from "effect";

import { definePlugin } from "#/fu4.ts";
import type { Plugin } from "#/fu4.ts";
import { settingsFrom, strictRules } from "#/plugin-settings.ts";

import type { AnyAudit } from "./audit.ts";
import { AUDITS } from "./audits.ts";
import { auditRule } from "./rule.ts";
import { settingsOf } from "./settings.ts";

const rulesOf = (audits: readonly AnyAudit[]): Plugin["rules"] => {
  const read = settingsOf(
    pipe(
      audits,
      Arr.map((audit) => audit.ident),
    ),
  );
  const ruleOf = auditRule(read);
  return strictRules(settingsFrom(read))(
    Rec.fromIterableWith(audits, (audit) => [audit.ident, ruleOf(audit)]),
  );
};

/** @hime5 fu4-rules.audit-workflows.zizmor-plugin */
export const zizmorPlugin: Plugin = definePlugin({ rules: rulesOf(AUDITS) });

export { inputOf } from "./input.ts";
export type { ZizmorOptions } from "./settings.ts";

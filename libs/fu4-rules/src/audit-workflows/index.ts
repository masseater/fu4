import { Array as Arr, Record as Rec, pipe } from "effect";

import { definePlugin } from "#/fu4.ts";
import type { Plugin } from "#/fu4.ts";
import { settingsFrom, strictRules } from "#/plugin-settings.ts";

import type { AnyAudit } from "./audit.ts";
import { AUDITS, CONCERNS } from "./concerns/index.ts";
import type { Concern } from "./concerns/index.ts";
import { auditRule } from "./rule.ts";
import { settingsOf } from "./settings.ts";

const identsOf = (audits: readonly AnyAudit[]): readonly string[] =>
  pipe(
    audits,
    Arr.map((audit) => audit.ident),
  );

const rulesOf = (audits: readonly AnyAudit[]): Plugin["rules"] => {
  const settings = settingsFrom(settingsOf(identsOf(audits)));
  const ruleOf = auditRule(settings);
  return strictRules(settings)(
    Rec.fromIterableWith(audits, (audit) => [audit.ident, ruleOf(audit)]),
  );
};

/** @hime5 fu4-rules.audit-workflows.zizmor-plugin */
export const zizmorPlugin: Plugin = definePlugin({ rules: rulesOf(AUDITS) });

/** @hime5 fu4-rules.audit-workflows.zizmor-concerns */
export const ZIZMOR_CONCERNS: Readonly<Record<Concern, readonly string[]>> = pipe(
  CONCERNS,
  Rec.map(identsOf),
);

export type { Concern } from "./concerns/index.ts";
export type { Confidence, Persona, Severity } from "./finding-model.ts";

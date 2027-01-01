import { defineRule } from "@r_masseater/fu4";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule, RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { settingsFrom } from "@r_masseater/fu4-rule-kit/plugin-settings";
import { inputOf } from "@r_masseater/fu4-zizmor-documents/input";
import { Effect, Option, Record as Rec, Result, pipe } from "effect";

import { findingsOf } from "#/auditing/index.ts";
import type { AnyAudit } from "#/auditing/index.ts";
import type { ParsedSettings } from "#/config/index.ts";
import { reportOf } from "#/findings/index.ts";
import type { Finding } from "#/findings/index.ts";
import { outsideContext } from "#/online/index.ts";

/** @hime5 fu4-zizmor-audits.plugin.read-settings */
type ReadSettings = (settings: RuleContext["settings"]) => ParsedSettings;

const reported =
  ({ report, source }: RuleContext) =>
  (found: readonly Finding[]): void => {
    for (const each of found) {
      report(reportOf(source)(each));
    }
  };

const checkOf = (audit: AnyAudit, read: ReadSettings): Rule["check"] => {
  const settingsOf = settingsFrom(read);
  const audited = findingsOf(audit);
  return (context) => {
    const outside = outsideContext(audit, settingsOf(context), context);
    return pipe(
      inputOf(context.kind)(context.filename)(context.source),
      Result.match({
        onFailure: () => Effect.succeed<readonly Finding[]>([]),
        onSuccess: (input) => audited({ ...outside, input }),
      }),
      Effect.map(reported(context)),
      Effect.orDie,
    );
  };
};

const needsOf =
  ({ needs = Option.none }: AnyAudit, read: ReadSettings): NonNullable<Rule["needs"]> =>
  (settings) =>
    pipe(read(settings), Result.getSuccess, Option.flatMap(needs));

export const auditRule =
  (read: ReadSettings) =>
  (audit: AnyAudit): Rule =>
    defineRule({
      meta: {
        description: audit.desc,
        docs: `https://docs.zizmor.sh/audits/#${audit.ident}`,
        kinds: Rec.values(INPUT_KIND),
        readsOtherFiles: audit.readsOtherFiles ?? false,
      },
      needs: needsOf(audit, read),
      check: checkOf(audit, read),
    });

import { Effect, Option, Record as Rec, Result, pipe } from "effect";

import type { AnyAudit } from "#/audit-workflows/audit.ts";
import type { Finding } from "#/audit-workflows/finding-model.ts";
import { defineRule, INPUT_KIND } from "#/fu4.ts";
import type { Rule, RuleContext } from "#/fu4.ts";
import { settingsFrom } from "#/plugin-settings.ts";

import { reportOf } from "./finding.ts";
import { inputOf } from "./input.ts";
import { outsideContext } from "./outside-context.ts";
import { findingsOf } from "./run.ts";
import type { ParsedSettings } from "./settings.ts";

/** @hime5 fu4-rules.audit-workflows.rule.read-settings */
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

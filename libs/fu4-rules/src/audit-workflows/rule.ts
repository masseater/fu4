import { Array as Arr, Effect, Option, Record as Rec } from "effect";

import type { AnyAudit } from "#/audit-workflows/audit.ts";
import type { Finding } from "#/audit-workflows/finding-model.ts";
import { githubFor } from "#/audit-workflows/github-client/index.ts";
import type { GitHubClient } from "#/audit-workflows/github.ts";
import { defineRule, INPUT_KIND } from "#/fu4.ts";
import type { Project, Rule, RuleContext } from "#/fu4.ts";

import { reportOf } from "./finding.ts";
import { inputOf } from "./input.ts";
import { findingsOf } from "./run.ts";
import type { ZizmorSettings } from "./settings.ts";

/** @hime5 fu4-rules.audit-workflows.rule.unbounded */
const UNBOUNDED = { concurrency: "unbounded" } as const;

const githubOf = (
  audit: AnyAudit,
  settings: ZizmorSettings,
  project: Project,
): Effect.Effect<Option.Option<GitHubClient>> => {
  if (audit.readsOtherFiles === true && settings.online) {
    return githubFor(settings.githubHost)(project.root);
  }
  return Effect.succeedNone;
};

const audited =
  (audit: AnyAudit, context: RuleContext) =>
  (settings: ZizmorSettings): Effect.Effect<readonly (readonly Finding[])[]> => {
    const inputs = Option.toArray(inputOf(context.kind)(context.filename)(context.source));
    return Effect.flatMap(githubOf(audit, settings, context.project), (github) =>
      Effect.forEach(
        inputs,
        (input) =>
          findingsOf(audit)({
            input,
            settings,
            project: context.project,
            parseScript: context.parseScript,
            github,
          }),
        UNBOUNDED,
      ),
    );
  };

const reported =
  (context: RuleContext) =>
  (found: readonly (readonly Finding[])[]): void => {
    for (const each of Arr.flatten(found)) {
      context.report(reportOf(context.source)(each));
    }
  };

/** @hime5 fu4-rules.audit-workflows.rule.settings-of */
type SettingsOf = (context: RuleContext) => ZizmorSettings;

const check =
  (settingsOf: SettingsOf, audit: AnyAudit) =>
  (context: RuleContext): Effect.Effect<void> =>
    audited(audit, context)(settingsOf(context)).pipe(Effect.map(reported(context)));

export const auditRule =
  (settingsOf: SettingsOf) =>
  (audit: AnyAudit): Rule =>
    defineRule({
      meta: {
        description: audit.desc,
        docs: `https://docs.zizmor.sh/audits/#${audit.ident}`,
        kinds: Rec.values(INPUT_KIND),
        readsOtherFiles: audit.readsOtherFiles ?? false,
      },
      check: check(settingsOf, audit),
    });

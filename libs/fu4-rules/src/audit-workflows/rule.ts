import { Array as Arr, Effect, Option, Record as Rec, Result } from "effect";

import type { AnyAudit } from "#/audit-workflows/audit.ts";
import type { Finding } from "#/audit-workflows/finding-model.ts";
import { githubFor } from "#/audit-workflows/github-client/index.ts";
import type { GitHubClient } from "#/audit-workflows/github.ts";
import { defineRule, INPUT_KIND } from "#/fu4.ts";
import type { Project, Rule, RuleContext } from "#/fu4.ts";

import { message, primaryColumn, primaryLocation } from "./finding.ts";
import { inputOf } from "./input.ts";
import { findingsOf } from "./run.ts";
import type { SettingsOf, ZizmorSettings } from "./settings.ts";

/** @hime5 fu4-rules.audit-workflows.rule.one-based */
const ONE_BASED = 1;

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
      const { start } = primaryLocation(each).concrete;
      context.report({
        line: start.row + ONE_BASED,
        column: primaryColumn(context.source.text)(each) + ONE_BASED,
        message: message(each),
        ...Option.match(each.fix, { onNone: () => ({}), onSome: (fix) => ({ fix }) }),
      });
    }
  };

const check =
  (settingsOf: SettingsOf, audit: AnyAudit) =>
  (context: RuleContext): Effect.Effect<void> => {
    const settings = settingsOf(context.settings);
    if (Result.isFailure(settings)) {
      return Effect.die(new Error(`invalid zizmor settings: ${settings.failure}`));
    }
    return audited(audit, context)(settings.success).pipe(Effect.map(reported(context)));
  };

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

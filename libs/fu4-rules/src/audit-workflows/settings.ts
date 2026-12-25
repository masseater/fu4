import { Option, Result, Schema, pipe } from "effect";

import type { Config } from "#/audit-workflows/config-model.ts";
import { PERSONAS, SEVERITIES, SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { Confidence, Persona, Severity } from "#/audit-workflows/finding-model.ts";
import { settingsReader } from "#/plugin-settings.ts";

import { loadConfig } from "./config-decode.ts";

/** @hime5 fu4-rules.audit-workflows.settings.zizmor-settings */
export interface ZizmorSettings {
  readonly config: Config;
  readonly persona: Persona;
  readonly minSeverity: Option.Option<Severity>;
  readonly minConfidence: Option.Option<Confidence>;
  readonly online: boolean;
  readonly githubHost: string;
}

/** @hime5 fu4-rules.audit-workflows.settings.parsed-settings */
export type ParsedSettings = Result.Result<ZizmorSettings, string>;

/** @hime5 fu4-rules.audit-workflows.settings.confidences */
export const CONFIDENCES: readonly Confidence[] = [SEVERITY.low, SEVERITY.medium, SEVERITY.high];

/** @hime5 fu4-rules.audit-workflows.settings.raw-settings */
const RawSettings = Schema.Struct({
  rules: Schema.optionalKey(Schema.Unknown),
  persona: Schema.optionalKey(Schema.Literals(PERSONAS)),
  minSeverity: Schema.optionalKey(Schema.Literals(SEVERITIES)),
  minConfidence: Schema.optionalKey(Schema.Literals(CONFIDENCES)),
  online: Schema.optionalKey(Schema.Boolean),
  githubHost: Schema.optionalKey(Schema.String),
});

const withConfig =
  (known: readonly string[]) =>
  (raw: typeof RawSettings.Type): ParsedSettings =>
    pipe(
      loadConfig(known)(raw.rules),
      Result.map((config) => ({
        config,
        persona: raw.persona ?? "regular",
        minSeverity: Option.fromNullishOr(raw.minSeverity),
        minConfidence: Option.fromNullishOr(raw.minConfidence),
        online: raw.online === true,
        githubHost: raw.githubHost ?? "github.com",
      })),
    );

export const settingsOf = (
  known: readonly string[],
): ((settings: Readonly<Record<string, unknown>>) => ParsedSettings) =>
  settingsReader("zizmor", RawSettings)(withConfig(known));

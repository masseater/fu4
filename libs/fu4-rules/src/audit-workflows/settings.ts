import { Result, Schema, pipe } from "effect";

import type { Config } from "#/audit-workflows/config-model.ts";
import { settingsReader } from "#/plugin-settings.ts";

import { RawRules, loadConfig } from "./config-decode.ts";

/** @hime5 fu4-rules.audit-workflows.settings.zizmor-settings */
export interface ZizmorSettings {
  readonly config: Config;
  readonly online: boolean;
}

/** @hime5 fu4-rules.audit-workflows.settings.parsed-settings */
export type ParsedSettings = Result.Result<ZizmorSettings, string>;

/** @hime5 fu4-rules.audit-workflows.settings.raw-settings */
const RawSettings = Schema.Struct({
  rules: Schema.optionalKey(RawRules),
  online: Schema.optionalKey(Schema.Boolean),
});

export type ZizmorOptions = typeof RawSettings.Type;

const withConfig =
  (known: readonly string[]) =>
  ({ rules = {}, online = false }: ZizmorOptions): ParsedSettings =>
    pipe(
      loadConfig(known)(rules),
      Result.map((config) => ({ config, online })),
    );

export const settingsOf = (
  known: readonly string[],
): ((settings: Readonly<Record<string, unknown>>) => ParsedSettings) =>
  settingsReader("zizmor", RawSettings)(withConfig(known));

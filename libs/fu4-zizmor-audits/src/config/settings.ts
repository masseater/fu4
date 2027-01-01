import { settingsReader } from "@r_masseater/fu4-rule-kit/plugin-settings";
import { Result, Schema, pipe } from "effect";

import { RawRules, loadConfig } from "./decode.ts";
import type { Config } from "./model.ts";

/** @hime5 fu4-zizmor-audits.config.zizmor-settings */
export interface ZizmorSettings {
  readonly config: Config;
  readonly online: boolean;
}

/** @hime5 fu4-zizmor-audits.config.parsed-settings */
export type ParsedSettings = Result.Result<ZizmorSettings, string>;

/** @hime5 fu4-zizmor-audits.config.raw-settings */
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

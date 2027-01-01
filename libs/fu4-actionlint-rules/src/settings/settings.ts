import { settingsFrom, settingsReader } from "@r_masseater/fu4-rule-kit/plugin-settings";
import { Option, Result, Schema } from "effect";

/** @hime5 fu4-actionlint-rules.settings.names */
const Names = Schema.String.pipe(Schema.Array, Schema.NullOr);

/** @hime5 fu4-actionlint-rules.settings.actionlint-settings */
const ActionlintSettings = Schema.Struct({
  "config-variables": Schema.optional(Names),
});

/** @hime5 fu4-actionlint-rules.settings.settings */
interface Settings {
  readonly configVariables: Option.Option<readonly string[]>;
}

export const readSettings = settingsReader(
  "actionlint",
  ActionlintSettings,
)((raw): Result.Result<Settings, string> =>
  Result.succeed({
    configVariables: Option.fromNullishOr(raw["config-variables"]),
  }),
);

export const settingsOf = settingsFrom(readSettings);

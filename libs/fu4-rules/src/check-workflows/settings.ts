import { Option, Result, Schema, pipe } from "effect";

import { settingsFrom, settingsReader } from "#/plugin-settings.ts";

/** @hime5 fu4-rules.check-workflows.settings.names */
const Names = Schema.String.pipe(Schema.Array, Schema.NullOr);

/** @hime5 fu4-rules.check-workflows.settings.runner */
const Runner = Schema.Struct({ labels: Schema.optional(Names) });

/** @hime5 fu4-rules.check-workflows.settings.actionlint-settings */
const ActionlintSettings = Schema.Struct({
  "self-hosted-runner": Runner.pipe(Schema.NullOr, Schema.optional),
  "config-variables": Schema.optional(Names),
});

/** @hime5 fu4-rules.settings.settings */
export interface Settings {
  readonly runnerLabels: readonly string[];
  readonly configVariables: Option.Option<readonly string[]>;
}

export const readSettings = settingsReader(
  "actionlint",
  ActionlintSettings,
)((raw): Result.Result<Settings, string> =>
  Result.succeed({
    runnerLabels: pipe(
      Option.fromNullishOr(raw["self-hosted-runner"]),
      Option.flatMap((runner) => Option.fromNullishOr(runner.labels)),
      Option.getOrElse((): readonly string[] => []),
    ),
    configVariables: Option.fromNullishOr(raw["config-variables"]),
  }),
);

export const settingsOf = settingsFrom(readSettings);

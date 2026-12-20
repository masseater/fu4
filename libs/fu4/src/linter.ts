import { defineLinter } from "@r_masseater/vpa-lintframe";
import { Schema } from "effect";

import type { Rule } from "#/config/index.ts";
import { lint } from "#/lint.ts";

/** @hime5 fu4.linter.own-settings */
const OwnSchema = Schema.Struct({
  settings: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
});

/**
 * @hime5 fu4.linter.linter
 * @stability experimental
 */
export const linter = defineLinter<Rule, typeof OwnSchema.fields>({
  files: [
    ".github/workflows/*.yml",
    ".github/workflows/*.yaml",
    "**/action.yml",
    "**/action.yaml",
    ".github/dependabot.yml",
    ".github/dependabot.yaml",
    ".pre-commit-config.yaml",
    ".pre-commit-hooks.yaml",
  ],
  scope: "file",
  settings: OwnSchema,
  lint,
});

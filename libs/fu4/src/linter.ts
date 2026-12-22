import { defineLinter } from "@r_masseater/vpa-lintframe";

import type { Rule } from "#/config/index.ts";
import { lint } from "#/lint.ts";
import { OwnSchema } from "#/own-settings.ts";

/**
 * @hime5 fu4.linter.linter
 * @stability experimental
 */
export const linter: ReturnType<typeof defineLinter<Rule, typeof OwnSchema.fields>> = defineLinter({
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

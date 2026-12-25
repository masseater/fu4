import type { mergeOutcomes } from "@r_masseater/vpa";
import { defineLinter } from "@r_masseater/vpa-lintframe";
import { Effect } from "effect";

import type { Rule } from "#/config/index.ts";
import { lint } from "#/lint.ts";
import { OwnSchema } from "#/own-settings.ts";
import { orderedBy } from "#/run-rules/index.ts";
import { refuseUnknownSettings } from "#/settings-names.ts";

type Outcome = ReturnType<typeof mergeOutcomes>;

type Fu4Linter = ReturnType<typeof defineLinter<Rule, typeof OwnSchema.fields>>;

/** @hime5 fu4.linter.framed */
const framed: Fu4Linter = defineLinter({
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

const ordered = orderedBy(({ file }: Outcome["findings"][number]) => file);

const inOrder = (outcome: Outcome): Outcome => ({
  ...outcome,
  findings: ordered(outcome.findings),
});

/**
 * @hime5 fu4.linter.linter
 * @stability experimental
 */
export const linter: Fu4Linter = {
  ...framed,
  check: (context) =>
    refuseUnknownSettings(context.key, context.settings).pipe(
      Effect.andThen(framed.check(context)),
      Effect.map(inOrder),
    ),
  plan: (request) =>
    refuseUnknownSettings(request.key, request.settings).pipe(Effect.andThen(framed.plan(request))),
};

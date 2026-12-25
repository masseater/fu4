import type { mergeOutcomes } from "@r_masseater/vpa";
import { defineLinter } from "@r_masseater/vpa-lintframe";
import { Array as Arr, Effect } from "effect";

import type { Rule } from "#/config/index.ts";
import { lint } from "#/lint.ts";
import { OwnSchema } from "#/own-settings.ts";
import { needingIn, refuseNeeding, refuseUnknownSettings, refuseWithoutKinds } from "#/refusals.ts";
import { orderedBy } from "#/run-rules/index.ts";

type Outcome = ReturnType<typeof mergeOutcomes>;

type Fu4Linter = ReturnType<typeof defineLinter<Rule, typeof OwnSchema.fields>>;

type PlanRequest = Parameters<Fu4Linter["plan"]>[0];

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

const refuse = Effect.fn(function* refuse({ key, root, settings }: Omit<PlanRequest, "files">) {
  yield* refuseUnknownSettings(key, settings);
  yield* refuseWithoutKinds(key, settings);
  const needing = needingIn(settings);
  if (Arr.isReadonlyArrayNonEmpty(needing)) {
    const plan = yield* framed.plan({ key, root, settings, files: [] });
    yield* refuseNeeding(key, needing)(plan.settings.settings ?? {});
  }
});

/**
 * @hime5 fu4.linter.linter
 * @stability experimental
 */
export const linter: Fu4Linter = {
  ...framed,
  check: (context) =>
    refuse(context).pipe(Effect.andThen(framed.check(context)), Effect.map(inOrder)),
  plan: (request) => refuse(request).pipe(Effect.andThen(framed.plan(request))),
};

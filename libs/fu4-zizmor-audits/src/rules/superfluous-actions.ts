import { Array as Arr, Option, Result, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  hidden,
  persona,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { Confidence, Persona } from "#/findings/index.ts";
import { parsePattern, patternMatches, usesRef } from "#/uses/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.superfluous-actions-meta */
const meta = {
  ident: "superfluous-actions",
  desc: "action functionality is already included by the runner",
} as const;

/** @hime5 fu4-zizmor-audits.rules.git-commit-advice */
const GIT_COMMIT = "use `git add`, `git commit`, and `git push` in a script step";

/** @hime5 fu4-zizmor-audits.rules.gh-release-advice */
const GH_RELEASE = "use `gh release` in a script step";

/** @hime5 fu4-zizmor-audits.rules.superfluous */
const SUPERFLUOUS: readonly (readonly [string, string, Persona, Confidence])[] = [
  ["ncipollo/release-action", GH_RELEASE, PERSONA.regular, SEVERITY.high],
  ["softprops/action-gh-release", GH_RELEASE, PERSONA.regular, SEVERITY.high],
  ["elgohr/Github-Release-Action", GH_RELEASE, PERSONA.regular, SEVERITY.high],
  [
    "peter-evans/create-pull-request",
    "use `gh pr create` in a script step",
    PERSONA.pedantic,
    SEVERITY.low,
  ],
  [
    "peter-evans/create-or-update-comment",
    "use `gh pr comment` or `gh issue comment` in a script step",
    PERSONA.pedantic,
    SEVERITY.low,
  ],
  [
    "dacbd/create-issue-action",
    "use `gh issue create` in a script step",
    PERSONA.regular,
    SEVERITY.high,
  ],
  [
    "actions-ecosystem/action-add-labels",
    "use `gh issue edit --add-label` or `gh pr edit --add-label` in a script step",
    PERSONA.regular,
    SEVERITY.high,
  ],
  [
    "actions-ecosystem/action-remove-labels",
    "use `gh issue edit --remove-label` or `gh pr edit --remove-label` in a script step",
    PERSONA.regular,
    SEVERITY.high,
  ],
  [
    "svenstaro/upload-release-action",
    "use `gh release create` and `gh release upload` in a script step",
    PERSONA.regular,
    SEVERITY.high,
  ],
  [
    "robinraju/release-downloader",
    "use `gh release download` in a script step",
    PERSONA.regular,
    SEVERITY.high,
  ],
  [
    "benc-uk/workflow-dispatch",
    "use `gh workflow run` in a script step",
    PERSONA.regular,
    SEVERITY.high,
  ],
  [
    "addnab/docker-run-action",
    "use `docker run` in a script step, or use a container step",
    PERSONA.regular,
    SEVERITY.high,
  ],
  ["sergeysova/jq-action", "use `jq` in a script step", PERSONA.regular, SEVERITY.high],
  [
    "dtolnay/rust-toolchain",
    "use `rustup` and/or `cargo` in a script step",
    PERSONA.pedantic,
    SEVERITY.medium,
  ],
  ["stefanzweifel/git-auto-commit-action", GIT_COMMIT, PERSONA.pedantic, SEVERITY.low],
  ["EndBug/add-and-commit", GIT_COMMIT, PERSONA.pedantic, SEVERITY.low],
];

/** @hime5 fu4-zizmor-audits.rules.patterns */
const PATTERNS = pipe(
  SUPERFLUOUS,
  Arr.map(([pattern, ...rest]) => [Result.getOrThrow(parsePattern(pattern)), ...rest] as const),
);

const inContainer = (view: StepView): boolean =>
  Option.exists(view.job, (job) => Option.isSome(job.model.container));

const personaIn =
  (view: StepView) =>
  (level: Persona): Persona => {
    if (inContainer(view)) {
      return PERSONA.auditor;
    }
    return level;
  };

const step = (view: StepView): Drafts => {
  const { body } = view;
  if (!isRepositoryBody(body)) {
    return [];
  }
  const { uses } = body;
  return pipe(
    PATTERNS,
    Arr.filter(([pattern]) => patternMatches(pattern)(usesRef(uses))),
    Arr.map(([, recommendation, level, certainty]) =>
      pipe(
        finding(meta),
        confidence(certainty),
        severity(SEVERITY.informational),
        persona(personaIn(view)(level)),
        at(view.locationWithGrip),
        atPath(
          view.location,
          withKeys("uses"),
          withinText(uses.raw),
          annotated(recommendation),
          primary,
        ),
        at(hidden(view.location)),
      ),
    ),
  );
};

/** @hime5 fu4-zizmor-audits.rules.superfluous-actions-audit */
export const superfluousActions: Audit = { ...meta, step, compositeStep: step };

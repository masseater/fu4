import { Effect, Option, pipe } from "effect";

import type { OutsideAudit } from "#/audit-workflows/audit.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { FindingDraft, SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import { at, confidence, finding, severity } from "#/audit-workflows/finding.ts";
import { isImpostor } from "#/audit-workflows/impostor.ts";
import { annotated, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import { unlessLocked } from "#/audit-workflows/lock.ts";
import { draftsIf, needsOnline, onlineCheck } from "#/audit-workflows/online.ts";
import {
  repoTargetCheck,
  reusableTargetCheck,
  stepTargetCheck,
} from "#/audit-workflows/uses-targets.ts";
import type { UsesTarget } from "#/audit-workflows/uses-targets.ts";
import { commitRef, refSlug } from "#/audit-workflows/uses.ts";

/** @hime5 fu4-rules.impostor-commit.meta */
const meta = {
  ident: "impostor-commit",
  desc: "commit with no history in referenced repository",
} as const;

/** @hime5 fu4-rules.impostor-commit.annotation */
const ANNOTATION = "uses a commit that doesn't belong to the specified org/repo";

const flagged = (target: UsesTarget): SymbolicLocation => {
  if (target.kind === "repo") {
    return pipe(target.location, withKeys("rev"), annotated(ANNOTATION), primary);
  }
  return pipe(
    target.location,
    withKeys("uses"),
    withinText(target.raw),
    primary,
    annotated(ANNOTATION),
  );
};

const draft = (target: UsesTarget): FindingDraft =>
  pipe(
    finding(meta),
    severity(SEVERITY.high),
    confidence(SEVERITY.high),
    at(target.grip),
    at(flagged(target)),
  );

const check = onlineCheck((target) => Option.all([refSlug(target.ref), commitRef(target.ref)]))(
  ({ client, found: [slug, sha], target }) =>
    Effect.map(isImpostor(client)(slug.full)(sha), draftsIf(draft(target))),
);

const step = stepTargetCheck(check);

/** @hime5 fu4-rules.impostor-commit.audit */
export const impostorCommit: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step: unlessLocked(step),
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
  preCommitRepo: repoTargetCheck(check),
};

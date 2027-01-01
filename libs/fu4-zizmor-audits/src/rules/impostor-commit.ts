import { isImpostor } from "@r_masseater/fu4-github-client/repositories";
import { Effect, Option, pipe } from "effect";

import type { OutsideAudit } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { FindingDraft, SymbolicLocation } from "#/findings/index.ts";
import { draftsIf, needsOnline, onlineCheck, unlessLocked } from "#/online/index.ts";
import { repoTargetCheck, reusableTargetCheck, stepTargetCheck } from "#/targets/index.ts";
import type { UsesTarget } from "#/targets/index.ts";
import { commitRef, refSlug } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.rules.impostor-commit-meta */
const meta = {
  ident: "impostor-commit",
  desc: "commit with no history in referenced repository",
} as const;

/** @hime5 fu4-zizmor-audits.rules.annotation */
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

/** @hime5 fu4-zizmor-audits.rules.impostor-commit-audit */
export const impostorCommit: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step: unlessLocked(step),
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
  preCommitRepo: repoTargetCheck(check),
};

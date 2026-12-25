import { Array as Arr, Effect, Option, pipe } from "effect";

import type { OutsideAudit } from "#/audit-workflows/audit.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { FindingDraft, SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import { at, confidence, finding, severity } from "#/audit-workflows/finding.ts";
import type { NamedRef } from "#/audit-workflows/github.ts";
import { annotated, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import { unlessLocked } from "#/audit-workflows/lock.ts";
import { draftsIf, needsOnline, onlineCheck } from "#/audit-workflows/online.ts";
import {
  repoTargetCheck,
  reusableTargetCheck,
  stepTargetCheck,
} from "#/audit-workflows/uses-targets.ts";
import type { UsesTarget } from "#/audit-workflows/uses-targets.ts";
import { refSlug, symbolicRef } from "#/audit-workflows/uses.ts";

/** @hime5 fu4-rules.ref-confusion.meta */
const meta = {
  ident: "ref-confusion",
  desc: "git ref for action with ambiguous ref type",
} as const;

/** @hime5 fu4-rules.ref-confusion.annotation */
const ANNOTATION = "uses a ref that's provided by both the branch and tag namespaces";

const locations = (target: UsesTarget): readonly SymbolicLocation[] => {
  if (target.kind === "repo") {
    return [
      pipe(target.location, withKeys("repo"), withinText(target.repo), annotated("this repo")),
      pipe(
        target.location,
        primary,
        withKeys("rev"),
        withinText(target.raw),
        annotated(ANNOTATION),
      ),
    ];
  }
  if (target.kind === "reusable") {
    return [pipe(target.location, primary, annotated(ANNOTATION))];
  }
  return [pipe(target.location, primary, withKeys("uses"), annotated(ANNOTATION))];
};

const draft = (target: UsesTarget): FindingDraft =>
  pipe(
    finding(meta),
    severity(SEVERITY.medium),
    confidence(SEVERITY.high),
    at(...locations(target)),
  );

const named =
  (name: string) =>
  (refs: readonly NamedRef[]): boolean =>
    pipe(
      refs,
      Arr.some((ref) => ref.name === name),
    );

const check = onlineCheck((target) => Option.all([refSlug(target.ref), symbolicRef(target.ref)]))(
  ({ client, found: [slug, name], target }) =>
    Effect.map(client.refs(slug.full), ({ branches, tags }) =>
      draftsIf(draft(target))(named(name)(branches) && named(name)(tags)),
    ),
);

const step = stepTargetCheck(check);

/** @hime5 fu4-rules.ref-confusion.audit */
export const refConfusion: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step: unlessLocked(step),
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
  preCommitRepo: repoTargetCheck(check),
};

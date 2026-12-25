import { Option, pipe } from "effect";

import type { AuditContext, Drafts, OutsideAudit } from "#/audit-workflows/audit.ts";
import type { Uses } from "#/audit-workflows/common-model.ts";
import { policyFor } from "#/audit-workflows/config.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import { at, atPath, confidence, finding, severity } from "#/audit-workflows/finding.ts";
import { annotated, hidden, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import { unlessLocked } from "#/audit-workflows/lock.ts";
import { displayPattern, isUnhashed, isUnpinned } from "#/audit-workflows/uses.ts";
import { jobLocation } from "#/audit-workflows/workflow.ts";

/** @hime5 fu4-rules.unpinned-uses.meta */
const meta = { ident: "unpinned-uses", desc: "unpinned action reference" } as const;

const annotationOf = (uses: Uses, context: AuditContext): Option.Option<string> => {
  if (uses.type !== "repository") {
    return Option.none();
  }
  const [pattern, policy] = policyFor(context.config.unpinnedUses)(uses);
  const described = pipe(
    pattern,
    Option.filter((each) => each.type !== "any"),
    Option.match({ onNone: () => "blanket", onSome: displayPattern }),
  );
  if (policy === "ref-pin") {
    return Option.liftPredicate(
      `action is not pinned to a ref or hash (required by ${described} policy)`,
      () => isUnpinned(uses),
    );
  }
  if (policy === "hash-pin") {
    return Option.liftPredicate(
      `action is not pinned to a hash (required by ${described} policy)`,
      () => isUnhashed(uses),
    );
  }
  return Option.none();
};

const check = (uses: Uses, location: SymbolicLocation, context: AuditContext): Drafts =>
  pipe(
    annotationOf(uses, context),
    Option.map((annotation) =>
      pipe(
        finding(meta),
        confidence(SEVERITY.high),
        severity(SEVERITY.high),
        at(hidden(location)),
        atPath(location, primary, withKeys("uses"), withinText(uses.raw), annotated(annotation)),
      ),
    ),
    Option.toArray,
  );

const compositeStep: NonNullable<OutsideAudit["compositeStep"]> = (view, context) => {
  if (view.body.type === "uses") {
    return check(view.body.uses, view.location, context);
  }
  return [];
};

/** @hime5 fu4-rules.unpinned-uses.audit */
export const unpinnedUses: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  step: unlessLocked(compositeStep),
  compositeStep,
  reusableJob: (job, context) => check(job.model.uses, jobLocation(job), context),
};

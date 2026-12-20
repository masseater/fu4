import { String as Str, pipe } from "effect";

import type { Audit, Drafts } from "#/audit-workflows/audit.ts";
import type { Uses } from "#/audit-workflows/common-model.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import { at, atPath, confidence, finding, severity } from "#/audit-workflows/finding.ts";
import { annotated, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import type { StepView } from "#/audit-workflows/step.ts";
import { jobLocation, jobLocationWithGrip } from "#/audit-workflows/workflow.ts";

/** @hime5 fu4-rules.self-repository.meta */
const meta = {
  ident: "self-repository",
  desc: "use GitHub's dedicated self-repository syntax",
} as const;

const check = (location: SymbolicLocation, grip: SymbolicLocation, uses: Uses): Drafts => {
  if (uses.type !== "local" || Str.startsWith("$")(uses.raw)) {
    return [];
  }
  return [
    pipe(
      finding(meta),
      severity(SEVERITY.low),
      confidence(SEVERITY.high),
      at(grip),
      atPath(
        location,
        withKeys("uses"),
        withinText(uses.raw),
        annotated("use '$/...' instead of './...'"),
        primary,
      ),
    ),
  ];
};

const step = (view: StepView): Drafts => {
  if (view.body.type !== "uses") {
    return [];
  }
  return check(view.location, view.locationWithGrip, view.body.uses);
};

/** @hime5 fu4-rules.self-repository.audit */
export const selfRepository: Audit = {
  ...meta,
  reusableJob: (job) => check(jobLocation(job), jobLocationWithGrip(job), job.model.uses),
  step,
  compositeStep: step,
};

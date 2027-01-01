import type { Uses } from "@r_masseater/fu4-zizmor-documents/common";
import { String as Str, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import { jobLocation, jobLocationWithGrip } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.self-repository-meta */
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

/** @hime5 fu4-zizmor-audits.rules.self-repository-audit */
export const selfRepository: Audit = {
  ...meta,
  reusableJob: (job) => check(jobLocation(job), jobLocationWithGrip(job), job.model.uses),
  step,
  compositeStep: step,
};

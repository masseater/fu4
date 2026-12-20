import { Option, pipe } from "effect";

import type { Audit } from "#/audit-workflows/audit.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import { atPath, confidence, finding, severity } from "#/audit-workflows/finding.ts";
import { annotated, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import { jobLocation } from "#/audit-workflows/workflow.ts";

/** @hime5 fu4-rules.secrets-inherit.meta */
const meta = {
  ident: "secrets-inherit",
  desc: "secrets unconditionally inherited by called workflow",
} as const;

/** @hime5 fu4-rules.secrets-inherit.audit */
export const secretsInherit: Audit = {
  ...meta,
  reusableJob: (job) => {
    if (!Option.exists(job.model.secrets, (secrets) => secrets.type === "inherit")) {
      return [];
    }
    return [
      pipe(
        finding(meta),
        atPath(
          jobLocation(job),
          primary,
          withKeys("uses"),
          withinText(job.model.uses.raw),
          annotated("this reusable workflow"),
        ),
        atPath(jobLocation(job), withKeys("secrets"), annotated("inherits all parent secrets")),
        confidence(SEVERITY.high),
        severity(SEVERITY.medium),
      ),
    ];
  },
};

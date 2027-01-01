import { Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  atPath,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import { jobLocation } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.secrets-inherit-meta */
const meta = {
  ident: "secrets-inherit",
  desc: "secrets unconditionally inherited by called workflow",
} as const;

/** @hime5 fu4-zizmor-audits.rules.secrets-inherit-audit */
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

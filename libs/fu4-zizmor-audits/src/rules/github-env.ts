import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, AuditContext, Drafts } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  atPath,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
} from "#/findings/index.ts";
import { environmentWrites } from "#/scripts/index.ts";
import { hasEvent } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.github-env-meta */
const meta = { ident: "github-env", desc: "dangerous use of environment file" } as const;

const check = (step: StepView, context: AuditContext): Drafts =>
  pipe(
    environmentWrites(context.parseScript)(step),
    Arr.map((destination) =>
      pipe(
        finding(meta),
        severity(SEVERITY.high),
        confidence(SEVERITY.low),
        atPath(
          step.location,
          primary,
          withKeys("run"),
          annotated(`write to ${destination} may allow code execution`),
        ),
      ),
    ),
  );

const hasDangerousTrigger = (step: StepView): boolean =>
  Option.exists(
    step.job,
    (job) =>
      hasEvent(job.workflow)(EVENT.workflow_run) ||
      hasEvent(job.workflow)(EVENT.pull_request_target),
  );

/** @hime5 fu4-zizmor-audits.rules.github-env-audit */
export const githubEnv: Audit = {
  ...meta,
  step: (step, context) => {
    if (!hasDangerousTrigger(step)) {
      return [];
    }
    return check(step, context);
  },
  compositeStep: check,
};

import type { NormalJob } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  persona,
  primary,
  severity,
  withKeys,
} from "#/findings/index.ts";
import type { FindingDraft, Severity, SymbolicLocation } from "#/findings/index.ts";
import { jobLocation, runnersOf } from "#/views/index.ts";
import type { Runner } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.self-hosted-runner-meta */
const meta = { ident: "self-hosted-runner", desc: "runs on a self-hosted runner" } as const;

const base = (
  job: NormalJob,
  annotation: string,
  level: Exclude<Severity, "informational" | "medium">,
): FindingDraft =>
  pipe(
    finding(meta),
    confidence(level),
    severity(SEVERITY.medium),
    persona(PERSONA.auditor),
    atPath(jobLocation(job), primary, withKeys("runs-on"), annotated(annotation)),
  );

/** @hime5 fu4-zizmor-audits.rules.located */
interface Located {
  readonly fromMatrix: boolean;
  readonly location: SymbolicLocation;
}

const withMatrix =
  (annotation: string, { fromMatrix, location }: Located) =>
  (draft: FindingDraft): FindingDraft => {
    if (fromMatrix) {
      return at(annotated(annotation)(withKeys("strategy")(location)))(draft);
    }
    return draft;
  };

const reported =
  (job: NormalJob) =>
  (runner: Runner): Drafts => {
    if (runner.type === "self-hosted") {
      if (runner.evidence === "runner-group") {
        return [base(job, "runner group used here", SEVERITY.high)];
      }
      return [
        withMatrix(
          "matrix declares self-hosted runner",
          runner,
        )(base(job, "self-hosted runner used here", SEVERITY.high)),
      ];
    }
    if (runner.type === "indeterminate" && runner.selfHostedEvidence) {
      return [
        withMatrix(
          "matrix may use self-hosted runners",
          runner,
        )(base(job, "expression may expand into a self-hosted runner", SEVERITY.low)),
      ];
    }
    return [];
  };

/** @hime5 fu4-zizmor-audits.rules.self-hosted-runner-audit */
export const selfHostedRunner: Audit = {
  ...meta,
  normalJob: (job, context) =>
    Arr.flatMap(
      runnersOf(job)({
        denyRunners: context.config.denyRunners,
        allowGroups: context.config.allowGroups,
      }),
      reported(job),
    ),
};

import type { NormalJob } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { annotated, finding, withKeys } from "#/findings/index.ts";
import type { FindingDraft } from "#/findings/index.ts";
import { jobLocation, runnersOf } from "#/views/index.ts";
import type { Runner } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.self-hosted-runner-meta */
const meta = { ident: "self-hosted-runner", desc: "runs on a self-hosted runner" } as const;

const base = (job: NormalJob, annotation: string): FindingDraft =>
  finding(meta)(pipe(jobLocation(job), withKeys("runs-on"), annotated(annotation)));

const reported =
  (job: NormalJob) =>
  (runner: Runner): Drafts => {
    if (runner.type === "self-hosted") {
      if (runner.runnerGroup) {
        return [base(job, "runner group used here")];
      }
      return [base(job, "self-hosted runner used here")];
    }
    if (runner.selfHostedEvidence) {
      return [base(job, "expression may expand into a self-hosted runner")];
    }
    return [];
  };

/** @hime5 fu4-zizmor-audits.rules.self-hosted-runner-audit */
export const selfHostedRunner: Audit = {
  ...meta,
  normalJob: (job, context) =>
    Arr.flatMap(runnersOf(job)({ denyRunners: context.config.denyRunners }), reported(job)),
};

import type { WorkflowInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  annotated,
  at,
  confidence,
  finding,
  persona,
  primary,
  severity,
  withKeys,
} from "#/findings/index.ts";
import type { AuditMeta, FindingDraft, SymbolicLocation } from "#/findings/index.ts";
import {
  isReusableOnly,
  jobLocation,
  jobLocationWithGrip,
  normalJobsOf,
  workflowLocation,
} from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.concurrency-limits-meta */
const meta: AuditMeta = {
  ident: "concurrency-limits",
  desc: "insufficient job-level concurrency limits",
};

const base = (location: SymbolicLocation): FindingDraft =>
  pipe(
    finding(meta),
    confidence(SEVERITY.high),
    severity(SEVERITY.low),
    persona(PERSONA.pedantic),
    at(location),
  );

const missing = (
  workflow: WorkflowInput,
  related: readonly SymbolicLocation[],
): readonly FindingDraft[] => {
  if (Arr.isReadonlyArrayEmpty(related)) {
    return [];
  }
  const location = pipe(
    workflowLocation(workflow),
    primary,
    withKeys("on"),
    annotated("workflow is missing concurrency setting"),
  );
  return [at(...related)(base(location))];
};

/** @hime5 fu4-zizmor-audits.rules.concurrency-limits-audit */
export const concurrencyLimits: Audit = {
  ...meta,
  workflow: (workflow) => {
    if (isReusableOnly(workflow)) {
      return [];
    }
    return Option.match(workflow.model.concurrency, {
      onSome: (concurrency) => {
        if (concurrency.type === "rich") {
          return [];
        }
        return [
          base(
            pipe(
              workflowLocation(workflow),
              primary,
              withKeys("concurrency"),
              annotated("workflow concurrency is missing cancel-in-progress"),
            ),
          ),
        ];
      },
      onNone: () => {
        const jobs = normalJobsOf(workflow);
        const bare = pipe(
          jobs,
          Arr.filter((job) => Option.exists(job.model.concurrency, (each) => each.type === "bare")),
          Arr.map((job) =>
            annotated("job concurrency is missing cancel-in-progress")(
              withKeys("concurrency")(jobLocation(job)),
            ),
          ),
        );
        const absent = pipe(
          jobs,
          Arr.filter((job) => Option.isNone(job.model.concurrency)),
          Arr.map((job) =>
            annotated("job affected by missing workflow concurrency")(jobLocationWithGrip(job)),
          ),
        );
        return [...missing(workflow, bare), ...missing(workflow, absent)];
      },
    });
  },
};

import type { WorkflowInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { annotated, finding, withKeys } from "#/findings/index.ts";
import type { AuditMeta, FindingDraft } from "#/findings/index.ts";
import { isReusableOnly, normalJobsOf, workflowLocation } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.concurrency-limits-meta */
const meta: AuditMeta = {
  ident: "concurrency-limits",
  desc: "insufficient job-level concurrency limits",
};

const missing = (workflow: WorkflowInput, affected: boolean): readonly FindingDraft[] => {
  if (!affected) {
    return [];
  }
  const location = pipe(
    workflowLocation(workflow),
    withKeys("on"),
    annotated("workflow is missing concurrency setting"),
  );
  return [finding(meta)(location)];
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
          finding(meta)(
            pipe(
              workflowLocation(workflow),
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
          Arr.some((job) => Option.exists(job.model.concurrency, (each) => each.type === "bare")),
        );
        const absent = pipe(
          jobs,
          Arr.some((job) => Option.isNone(job.model.concurrency)),
        );
        return [...missing(workflow, bare), ...missing(workflow, absent)];
      },
    });
  },
};

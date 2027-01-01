import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { finding, tip } from "#/findings/index.ts";
import { jobLocationWithGrip, normalJobsOf, workflowLocation } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.anonymous-definition-meta */
const meta = {
  ident: "anonymous-definition",
  desc: "workflow or action definition without a name",
} as const;

/** @hime5 fu4-zizmor-audits.rules.anonymous-definition-audit */
export const anonymousDefinition: Audit = {
  ...meta,
  workflow: (workflow) => {
    const named: Drafts = Option.match(workflow.model.name, {
      onSome: () => [],
      onNone: () => [
        pipe(
          finding(meta)(workflowLocation(workflow)),
          tip("use 'name: ...' to give this workflow a name"),
        ),
      ],
    });
    const jobs = pipe(
      normalJobsOf(workflow),
      Arr.filter((job) => Option.isNone(job.model.name)),
      Arr.map((job) =>
        pipe(
          finding(meta)(jobLocationWithGrip(job)),
          tip("use 'name: ...' to give this job a name"),
        ),
      ),
    );
    return [...named, ...jobs];
  },
};

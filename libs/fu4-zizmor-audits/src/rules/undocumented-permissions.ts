import { CACHE_MODE } from "@r_masseater/fu4-workflow-model/model";
import type { Permissions } from "@r_masseater/fu4-zizmor-documents/workflow";
import type { Document } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import { Array as Arr, Result, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  annotated,
  at,
  concretize,
  confidence,
  finding,
  isMeaningful,
  persona,
  primary,
  severity,
  withKeys,
} from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import { jobLocation, jobsOf, workflowLocation } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.undocumented-permissions-meta */
const meta = {
  ident: "undocumented-permissions",
  desc: "permissions without explanatory comments",
} as const;

const documented =
  (document: Document) =>
  (location: SymbolicLocation): boolean =>
    pipe(
      concretize(document)(location),
      Result.map((found) => pipe(found.concrete.comments, Arr.some(isMeaningful))),
      Result.getOrElse(() => false),
    );

/** @hime5 fu4-zizmor-audits.rules.none */
const NONE = 0;

const check = (
  document: Document,
  permissions: Permissions,
  location: SymbolicLocation,
): Drafts => {
  if (permissions.type !== "explicit" || permissions.permissions.size === NONE) {
    return [];
  }
  const base = primary(location);
  const undocumented = pipe(
    [...permissions.permissions],
    Arr.filter(([, permission]) => permission !== CACHE_MODE.none),
    Arr.filter(([name, permission]) => !(name === "contents" && permission === CACHE_MODE.read)),
    Arr.map(([name]) => withKeys("permissions", name)(base)),
    Arr.filter((each) => !documented(document)(each)),
    Arr.map(annotated("needs an explanatory comment")),
  );
  if (Arr.isReadonlyArrayEmpty(undocumented)) {
    return [];
  }
  return [
    pipe(
      finding(meta),
      severity(SEVERITY.low),
      confidence(SEVERITY.high),
      persona(PERSONA.pedantic),
      at(...undocumented),
    ),
  ];
};

/** @hime5 fu4-zizmor-audits.rules.undocumented-permissions-audit */
export const undocumentedPermissions: Audit = {
  ...meta,
  workflow: (workflow) => [
    ...check(workflow.document, workflow.model.permissions, workflowLocation(workflow)),
    ...Arr.flatMap(jobsOf(workflow), (job) =>
      check(workflow.document, job.job.model.permissions, jobLocation(job.job)),
    ),
  ],
};

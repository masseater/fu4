import { Array as Arr, Result, pipe } from "effect";

import type { Audit, Drafts } from "#/audit-workflows/audit.ts";
import type { Permissions } from "#/audit-workflows/common-model.ts";
import { CACHE_MODE } from "#/audit-workflows/common-model.ts";
import { PERSONA, SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import { at, confidence, finding, persona, severity } from "#/audit-workflows/finding.ts";
import {
  annotated,
  concretize,
  isMeaningful,
  primary,
  withKeys,
} from "#/audit-workflows/location.ts";
import { jobLocation, jobsOf, workflowLocation } from "#/audit-workflows/workflow.ts";
import type { Document } from "#/yamlpath/index.ts";

/** @hime5 fu4-rules.undocumented-permissions.meta */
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

/** @hime5 fu4-rules.undocumented-permissions.none */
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

/** @hime5 fu4-rules.undocumented-permissions.audit */
export const undocumentedPermissions: Audit = {
  ...meta,
  workflow: (workflow) => [
    ...check(workflow.document, workflow.model.permissions, workflowLocation(workflow)),
    ...Arr.flatMap(jobsOf(workflow), (job) =>
      check(workflow.document, job.job.model.permissions, jobLocation(job.job)),
    ),
  ],
};

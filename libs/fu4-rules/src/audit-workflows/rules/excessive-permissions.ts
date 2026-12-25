import { Array as Arr, Boolean as Bool, Option, pipe } from "effect";

import type { Audit } from "#/audit-workflows/audit.ts";
import type { Permissions, BasePermission } from "#/audit-workflows/common-model.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type {
  Confidence,
  Persona,
  Severity,
  SymbolicLocation,
} from "#/audit-workflows/finding-model.ts";
import { at, confidence, finding, persona, severity } from "#/audit-workflows/finding.ts";
import { annotated, primary, withKeys } from "#/audit-workflows/location.ts";
import {
  isReusableOnly,
  jobLocation,
  jobsOf,
  workflowLocation,
} from "#/audit-workflows/workflow.ts";
import { CACHE_MODE } from "#/workflow/index.ts";

/** @hime5 fu4-rules.excessive-permissions.meta */
const meta = { ident: "excessive-permissions", desc: "overly broad permissions" } as const;

/** @hime5 fu4-rules.excessive-permissions.scope-severities */
const KNOWN: ReadonlyMap<string, Severity> = new Map<string, Severity>([
  ["actions", SEVERITY.high],
  ["artifact-metadata", SEVERITY.medium],
  ["attestations", SEVERITY.high],
  ["checks", SEVERITY.medium],
  ["code-quality", SEVERITY.medium],
  ["contents", SEVERITY.high],
  ["deployments", SEVERITY.high],
  ["discussions", SEVERITY.medium],
  ["id-token", SEVERITY.high],
  ["issues", SEVERITY.high],
  ["models", SEVERITY.low],
  ["packages", SEVERITY.high],
  ["pages", SEVERITY.high],
  ["pull-requests", SEVERITY.high],
  ["repository-projects", SEVERITY.medium],
  ["security-events", SEVERITY.medium],
  ["statuses", SEVERITY.low],
]);

/** @hime5 fu4-rules.excessive-permissions.verdict */
type Verdict = readonly [Severity, Confidence, SymbolicLocation];

/** @hime5 fu4-rules.excessive-permissions.default-annotation */
const DEFAULT_PERMISSIONS = "default permissions used due to no permissions: block";

const isDefault = (permissions: Permissions): boolean =>
  permissions.type === "base" && permissions.base === "default";

const baseVerdict = (
  base: Exclude<BasePermission, "default">,
  location: SymbolicLocation,
): Verdict => {
  if (base === "read-all") {
    return [
      SEVERITY.medium,
      SEVERITY.high,
      annotated("uses read-all permissions")(withKeys("permissions")(location)),
    ];
  }
  return [
    SEVERITY.high,
    SEVERITY.high,
    annotated("uses write-all permissions")(withKeys("permissions")(location)),
  ];
};

const workflowVerdicts = (
  permissions: Permissions,
  location: SymbolicLocation,
): readonly Verdict[] => {
  if (permissions.type === "base") {
    if (permissions.base === "default") {
      return [[SEVERITY.medium, SEVERITY.medium, annotated(DEFAULT_PERMISSIONS)(location)]];
    }
    return [baseVerdict(permissions.base, location)];
  }
  return pipe(
    [...permissions.permissions],
    Arr.filter(([, permission]) => permission === CACHE_MODE.write),
    Arr.map(([name]): Verdict => [
      KNOWN.get(name) ?? SEVERITY.medium,
      SEVERITY.high,
      annotated(`${name}: write is overly broad at the workflow level`)(
        withKeys("permissions", name)(location),
      ),
    ]),
  );
};

const jobVerdict = (
  permissions: Permissions,
  explicitParent: boolean,
  location: SymbolicLocation,
): Option.Option<Verdict> => {
  if (permissions.type !== "base") {
    return Option.none();
  }
  if (permissions.base === "default") {
    return Option.liftPredicate<Verdict>(
      [SEVERITY.medium, SEVERITY.medium, annotated(DEFAULT_PERMISSIONS)(location)],
      () => !explicitParent,
    );
  }
  return Option.some(baseVerdict(permissions.base, location));
};

/** @hime5 fu4-rules.excessive-permissions.single-job */
const SINGLE = 1;

const personaFor = (pedantic: boolean): Persona =>
  Bool.match(pedantic, { onTrue: () => "pedantic", onFalse: () => "regular" });

/** @hime5 fu4-rules.excessive-permissions.audit */
export const excessivePermissions: Audit = {
  ...meta,
  workflow: (workflow) => {
    const jobs = jobsOf(workflow);
    const allExplicit = pipe(
      jobs,
      Arr.every((job) => !isDefault(job.job.model.permissions)),
    );
    const explicitParent = !isDefault(workflow.model.permissions);
    const reusableOnly = isReusableOnly(workflow);
    const workflowPersona = personaFor(
      workflow.model.jobs.length === SINGLE || allExplicit || reusableOnly,
    );
    const workflowAt = primary(workflowLocation(workflow));
    const own = Arr.map(
      workflowVerdicts(workflow.model.permissions, workflowAt),
      ([level, certainty, location]) =>
        pipe(
          finding(meta),
          severity(level),
          confidence(certainty),
          persona(workflowPersona),
          at(location),
        ),
    );
    const perJob = pipe(
      jobs,
      Arr.flatMap((job) => {
        const location = jobLocation(job.job);
        const jobPersona = personaFor(job.type === "normal" && reusableOnly);
        return pipe(
          jobVerdict(job.job.model.permissions, explicitParent, location),
          Option.map(([level, certainty, permLocation]) =>
            pipe(
              finding(meta),
              severity(level),
              confidence(certainty),
              persona(jobPersona),
              at(location),
              at(primary(permLocation)),
            ),
          ),
          Option.toArray,
        );
      }),
    );
    return [...own, ...perJob];
  },
};

import { PERMISSION_LEVEL } from "@r_masseater/fu4-zizmor-documents/workflow";
import type { BasePermission, Permissions } from "@r_masseater/fu4-zizmor-documents/workflow";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { annotated, at, finding, primary, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import { jobLocation, jobsOf, workflowLocation } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.excessive-permissions-meta */
const meta = { ident: "excessive-permissions", desc: "overly broad permissions" } as const;

/** @hime5 fu4-zizmor-audits.rules.default-annotation */
const DEFAULT_PERMISSIONS = "default permissions used due to no permissions: block";

const isDefault = (permissions: Permissions): boolean =>
  permissions.type === "base" && permissions.base === "default";

const broadBase = (
  base: Exclude<BasePermission, "default">,
  location: SymbolicLocation,
): SymbolicLocation => annotated(`uses ${base} permissions`)(withKeys("permissions")(location));

const broadInWorkflow = (
  permissions: Permissions,
  location: SymbolicLocation,
): readonly SymbolicLocation[] => {
  if (permissions.type === "base") {
    if (permissions.base === "default") {
      return [annotated(DEFAULT_PERMISSIONS)(location)];
    }
    return [broadBase(permissions.base, location)];
  }
  return pipe(
    [...permissions.permissions],
    Arr.filter(([, permission]) => permission === PERMISSION_LEVEL.write),
    Arr.map(([name]) =>
      annotated(`${name}: write is overly broad at the workflow level`)(
        withKeys("permissions", name)(location),
      ),
    ),
  );
};

const broadInJob = (
  permissions: Permissions,
  explicitParent: boolean,
  location: SymbolicLocation,
): Option.Option<SymbolicLocation> => {
  if (permissions.type !== "base") {
    return Option.none();
  }
  if (permissions.base === "default") {
    return Option.liftPredicate(annotated(DEFAULT_PERMISSIONS)(location), () => !explicitParent);
  }
  return Option.some(broadBase(permissions.base, location));
};

/** @hime5 fu4-zizmor-audits.rules.excessive-permissions-audit */
export const excessivePermissions: Audit = {
  ...meta,
  workflow: (workflow) => {
    const explicitParent = !isDefault(workflow.model.permissions);
    const workflowAt = primary(workflowLocation(workflow));
    const own = Arr.map(broadInWorkflow(workflow.model.permissions, workflowAt), (location) =>
      at(location)(finding(meta)),
    );
    const perJob = pipe(
      jobsOf(workflow),
      Arr.flatMap(({ job }) => {
        const location = jobLocation(job);
        return pipe(
          broadInJob(job.model.permissions, explicitParent, location),
          Option.map((broadAt) => pipe(finding(meta), at(location), at(primary(broadAt)))),
          Option.toArray,
        );
      }),
    );
    return [...own, ...perJob];
  },
};

import type { NormalJob, ReusableJob } from "@r_masseater/fu4-zizmor-documents/input";
import { PERMISSION_LEVEL } from "@r_masseater/fu4-zizmor-documents/workflow";
import type { Permissions } from "@r_masseater/fu4-zizmor-documents/workflow";

export const effectivePermissions = (job: NormalJob | ReusableJob): Permissions => {
  if (job.model.permissions.type === "base" && job.model.permissions.base === "default") {
    return job.workflow.model.permissions;
  }
  return job.model.permissions;
};

export const hasIdToken = (job: NormalJob): boolean => {
  const permissions = effectivePermissions(job);
  if (permissions.type === "base") {
    return permissions.base === "write-all";
  }
  return permissions.permissions.get("id-token") === PERMISSION_LEVEL.write;
};

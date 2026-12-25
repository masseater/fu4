import type { AnyAudit } from "#/audit-workflows/audit.ts";
import {
  impostorCommit,
  knownVulnerableActions,
  refConfusion,
  refVersionMismatch,
  staleActionRefs,
} from "#/audit-workflows/rules/index.ts";

/** @hime5 fu4-rules.audit-concerns.references */
export const REFERENCES: readonly AnyAudit[] = [
  impostorCommit,
  refConfusion,
  refVersionMismatch,
  staleActionRefs,
  knownVulnerableActions,
];

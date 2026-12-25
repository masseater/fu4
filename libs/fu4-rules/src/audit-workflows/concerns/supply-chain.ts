import type { AnyAudit } from "#/audit-workflows/audit.ts";
import {
  adhocPackages,
  archivedUses,
  forbiddenUses,
  selfRepository,
  superfluousActions,
  typosquatUses,
  unpinnedImages,
  unpinnedTools,
  unpinnedUses,
} from "#/audit-workflows/rules/index.ts";

/** @hime5 fu4-rules.audit-concerns.supply-chain */
export const SUPPLY_CHAIN: readonly AnyAudit[] = [
  unpinnedUses,
  unpinnedImages,
  unpinnedTools,
  forbiddenUses,
  archivedUses,
  typosquatUses,
  superfluousActions,
  selfRepository,
  adhocPackages,
];

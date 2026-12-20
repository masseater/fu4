import type { Audit } from "#/audit-workflows/audit.ts";
import {
  dependabotCooldown,
  dependabotExecution,
  insecureUrlScheme,
} from "#/audit-workflows/rules/index.ts";

/** @hime5 fu4-rules.audit-concerns.config */
export const CONFIG: readonly Audit[] = [
  dependabotExecution,
  dependabotCooldown,
  insecureUrlScheme,
];

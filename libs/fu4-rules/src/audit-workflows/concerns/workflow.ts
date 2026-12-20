import type { Audit } from "#/audit-workflows/audit.ts";
import {
  anonymousDefinition,
  cachePoisoning,
  concurrencyLimits,
  dangerousCheckout,
  dangerousTriggers,
  excessivePermissions,
  misfeature,
  selfHostedRunner,
  undocumentedPermissions,
} from "#/audit-workflows/rules/index.ts";

/** @hime5 fu4-rules.audit-concerns.workflow */
export const WORKFLOW: readonly Audit[] = [
  dangerousCheckout,
  dangerousTriggers,
  cachePoisoning,
  selfHostedRunner,
  excessivePermissions,
  undocumentedPermissions,
  concurrencyLimits,
  anonymousDefinition,
  misfeature,
];

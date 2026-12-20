import type { Audit } from "#/audit-workflows/audit.ts";
import {
  artipacked,
  githubApp,
  hardcodedContainerCredentials,
  overprovisionedSecrets,
  secretsInherit,
  secretsOutsideEnv,
  unredactedSecrets,
  useTrustedPublishing,
} from "#/audit-workflows/rules/index.ts";

/** @hime5 fu4-rules.audit-concerns.credentials */
export const CREDENTIALS: readonly Audit[] = [
  artipacked,
  secretsInherit,
  secretsOutsideEnv,
  overprovisionedSecrets,
  unredactedSecrets,
  hardcodedContainerCredentials,
  githubApp,
  useTrustedPublishing,
];

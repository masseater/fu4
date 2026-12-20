import type { Audit } from "#/audit-workflows/audit.ts";
import {
  botConditions,
  githubEnv,
  insecureCommands,
  obfuscation,
  templateInjection,
  unsoundCondition,
  unsoundContains,
  unsoundTernary,
} from "#/audit-workflows/rules/index.ts";

/** @hime5 fu4-rules.audit-concerns.injection */
export const INJECTION: readonly Audit[] = [
  templateInjection,
  githubEnv,
  insecureCommands,
  obfuscation,
  unsoundCondition,
  unsoundContains,
  unsoundTernary,
  botConditions,
];

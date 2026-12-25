import type { Option } from "effect";

import type { UsesPattern } from "#/audit-workflows/uses.ts";

/** @hime5 fu4-rules.config-model.uses-policy-by-name */
export const USES_POLICY = { any: "any", refPin: "ref-pin", hashPin: "hash-pin" } as const;

export const USES_POLICIES = [USES_POLICY.any, USES_POLICY.refPin, USES_POLICY.hashPin] as const;

export type UsesPolicy = (typeof USES_POLICIES)[number];

/**
 * @hime5 fu4-rules.config-model.access-by-name
 */
export const ACCESS = { allow: "allow", deny: "deny" } as const;

export const ALLOW_DENY = [ACCESS.allow, ACCESS.deny] as const;

export type AllowDeny = (typeof ALLOW_DENY)[number];

/** @hime5 fu4-rules.config-model.policy-entry */
export type PolicyEntry = readonly [UsesPattern, UsesPolicy];

/** @hime5 fu4-rules.config-model.unpinned-uses-policies */
export interface UnpinnedUsesPolicies {
  readonly tree: ReadonlyMap<string, readonly PolicyEntry[]>;
  readonly fallback: UsesPolicy;
}

/** @hime5 fu4-rules.config-model.config */
export interface Config {
  readonly cooldownDays: number;
  readonly forbiddenUses: Option.Option<{
    readonly type: AllowDeny;
    readonly patterns: readonly UsesPattern[];
  }>;
  readonly secretsAllow: ReadonlySet<string>;
  readonly unpinnedUses: UnpinnedUsesPolicies;
  readonly knownVulnerableAllow: ReadonlySet<string>;
  readonly denyRunners: ReadonlySet<string>;
  readonly allowGroups: ReadonlySet<string>;
}

import type { AllowDeny } from "@r_masseater/fu4-zizmor-documents/dependabot";
import type { Option } from "effect";

import type { UsesPattern } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.config.uses-policy-by-name */
export const USES_POLICY = { any: "any", refPin: "ref-pin", hashPin: "hash-pin" } as const;

export const USES_POLICIES = [USES_POLICY.any, USES_POLICY.refPin, USES_POLICY.hashPin] as const;

export type UsesPolicy = (typeof USES_POLICIES)[number];

/** @hime5 fu4-zizmor-audits.config.policy-entry */
export type PolicyEntry = readonly [UsesPattern, UsesPolicy];

/** @hime5 fu4-zizmor-audits.config.unpinned-uses-policies */
export interface UnpinnedUsesPolicies {
  readonly tree: ReadonlyMap<string, readonly PolicyEntry[]>;
  readonly fallback: UsesPolicy;
}

/** @hime5 fu4-zizmor-audits.config.config */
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

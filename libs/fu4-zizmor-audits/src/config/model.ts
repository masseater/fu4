import type { AllowDeny } from "@r_masseater/fu4-zizmor-documents/dependabot";
import type { Option } from "effect";

import type { UsesPattern } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.config.config */
export interface Config {
  readonly cooldownDays: number;
  readonly forbiddenUses: Option.Option<{
    readonly type: AllowDeny;
    readonly patterns: readonly UsesPattern[];
  }>;
  readonly denyRunners: ReadonlySet<string>;
}

import { Option, String as Str } from "effect";

import type { Audit, Drafts } from "#/audit-workflows/audit.ts";
import { PERSONA, SEVERITY } from "#/audit-workflows/finding-model.ts";
import { at, confidence, persona, severity, singleDraft } from "#/audit-workflows/finding.ts";
import {
  repoTargetCheck,
  reusableTargetCheck,
  stepTargetCheck,
} from "#/audit-workflows/uses-targets.ts";
import type { UsesTarget } from "#/audit-workflows/uses-targets.ts";
import { refSlug } from "#/audit-workflows/uses.ts";
import type { RepoRef } from "#/audit-workflows/uses.ts";
import archived from "#/upstream/zizmor/archived-repos.json" with { type: "json" };

/** @hime5 fu4-rules.archived-uses.meta */
const meta = {
  ident: "archived-uses",
  desc: "action or reusable workflow from archived repository",
} as const;

/** @hime5 fu4-rules.archived-uses.archived-repositories */
const ARCHIVED: ReadonlySet<string> = new Set(archived);

const isArchived = (ref: RepoRef): boolean =>
  Option.exists(refSlug(ref), (slug) =>
    ARCHIVED.has(`${Str.toLowerCase(slug.owner)}/${Str.toLowerCase(slug.repo)}`),
  );

const check = (target: UsesTarget): Drafts => {
  if (!isArchived(target.ref)) {
    return [];
  }
  return singleDraft(
    meta,
    confidence(SEVERITY.high),
    severity(SEVERITY.medium),
    persona(PERSONA.regular),
    at(target.grip),
    at(target.at("repository is archived")),
  );
};

const step = stepTargetCheck(check);

/** @hime5 fu4-rules.archived-uses.audit */
export const archivedUses: Audit = {
  ...meta,
  step,
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
  preCommitRepo: repoTargetCheck(check),
};

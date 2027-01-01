import archived from "@r_masseater/fu4-github-data/zizmor/archived-repos.json" with { type: "json" };
import { Option, String as Str } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  at,
  confidence,
  persona,
  severity,
  singleDraft,
} from "#/findings/index.ts";
import { repoTargetCheck, reusableTargetCheck, stepTargetCheck } from "#/targets/index.ts";
import type { UsesTarget } from "#/targets/index.ts";
import { refSlug } from "#/uses/index.ts";
import type { RepoRef } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.rules.archived-uses-meta */
const meta = {
  ident: "archived-uses",
  desc: "action or reusable workflow from archived repository",
} as const;

/** @hime5 fu4-zizmor-audits.rules.archived-repositories */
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

/** @hime5 fu4-zizmor-audits.rules.archived-uses-audit */
export const archivedUses: Audit = {
  ...meta,
  step,
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
  preCommitRepo: repoTargetCheck(check),
};

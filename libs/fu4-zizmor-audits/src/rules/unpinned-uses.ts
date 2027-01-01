import { Option, pipe } from "effect";

import type { Drafts, OutsideAudit } from "#/auditing/index.ts";
import {
  annotated,
  at,
  atPath,
  finding,
  hidden,
  primary,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { FindingDraft } from "#/findings/index.ts";
import { unlessLocked } from "#/online/index.ts";
import { repoTargetCheck, reusableTargetCheck, stepTargetCheck } from "#/targets/index.ts";
import type { UsesTarget } from "#/targets/index.ts";
import { commitRef } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.rules.unpinned-uses-meta */
const meta = { ident: "unpinned-uses", desc: "unpinned repository reference" } as const;

/** @hime5 fu4-zizmor-audits.rules.unpinned */
const UNPINNED = "is not pinned to a hash (required by blanket policy)";

const isUnpinned = ({ ref }: UsesTarget): boolean => Option.isNone(commitRef(ref));

const placed = (target: UsesTarget, key: string): FindingDraft =>
  pipe(
    finding(meta),
    at(hidden(target.location)),
    atPath(target.location, primary, withKeys(key), withinText(target.raw), annotated(UNPINNED)),
  );

const check = (target: UsesTarget): Drafts => {
  if (isUnpinned(target)) {
    return [placed(target, "uses")];
  }
  return [];
};

const checkRepo = (target: UsesTarget): Drafts => {
  if (isUnpinned(target)) {
    const hook = target.at("this pre-commit hook");
    return [pipe(placed(target, "rev"), at({ ...hook, kind: "related" }))];
  }
  return [];
};

const compositeStep = stepTargetCheck(check);

/** @hime5 fu4-zizmor-audits.rules.unpinned-uses-audit */
export const unpinnedUses: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  step: unlessLocked(compositeStep),
  compositeStep,
  reusableJob: reusableTargetCheck(check),
  preCommitRepo: repoTargetCheck(checkRepo),
};

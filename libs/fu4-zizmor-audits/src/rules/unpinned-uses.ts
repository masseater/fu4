import { Option, pipe } from "effect";

import type { AuditContext, Drafts, OutsideAudit, OutsideContext } from "#/auditing/index.ts";
import { USES_POLICY, policyFor } from "#/config/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  hidden,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { FindingDraft } from "#/findings/index.ts";
import { unlessLocked } from "#/online/index.ts";
import { repoTargetCheck, reusableTargetCheck, stepTargetCheck } from "#/targets/index.ts";
import type { UsesTarget } from "#/targets/index.ts";
import { commitRef, displayPattern } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.rules.unpinned-uses-meta */
const meta = { ident: "unpinned-uses", desc: "unpinned repository reference" } as const;

const annotationOf = ({ ref }: UsesTarget, context: AuditContext): Option.Option<string> => {
  const [pattern, policy] = policyFor(context.config.unpinnedUses)(ref);
  if (policy !== USES_POLICY.hashPin || Option.isSome(commitRef(ref))) {
    return Option.none();
  }
  const described = Option.match(pattern, { onNone: () => "blanket", onSome: displayPattern });
  return Option.some(`is not pinned to a hash (required by ${described} policy)`);
};

const placed =
  (target: UsesTarget, key: string) =>
  (annotation: string): FindingDraft =>
    pipe(
      finding(meta),
      confidence(SEVERITY.high),
      severity(SEVERITY.high),
      at(hidden(target.location)),
      atPath(
        target.location,
        primary,
        withKeys(key),
        withinText(target.raw),
        annotated(annotation),
      ),
    );

const check = (target: UsesTarget, context: OutsideContext): Drafts =>
  pipe(annotationOf(target, context), Option.map(placed(target, "uses")), Option.toArray);

const checkRepo = (target: UsesTarget, context: OutsideContext): Drafts => {
  const hook = target.at("this pre-commit hook");
  return pipe(
    annotationOf(target, context),
    Option.map(placed(target, "rev")),
    Option.map(at({ ...hook, kind: "related" })),
    Option.toArray,
  );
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

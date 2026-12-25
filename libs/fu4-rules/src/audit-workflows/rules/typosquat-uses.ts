import { Effect, Option, String as Str, pipe } from "effect";

import type { Drafts, OutsideAudit, OutsideContext, Produced } from "#/audit-workflows/audit.ts";
import { PERSONA, SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { Confidence, FindingDraft } from "#/audit-workflows/finding-model.ts";
import { at, confidence, finding, persona, severity, tip } from "#/audit-workflows/finding.ts";
import { asking } from "#/audit-workflows/online.ts";
import { firstSquat } from "#/audit-workflows/typosquat.ts";
import {
  repoTargetCheck,
  reusableTargetCheck,
  stepTargetCheck,
} from "#/audit-workflows/uses-targets.ts";
import type { UsesTarget } from "#/audit-workflows/uses-targets.ts";
import { refSlug } from "#/audit-workflows/uses.ts";
import type { RepoRef } from "#/audit-workflows/uses.ts";

/** @hime5 fu4-rules.typosquat-uses.meta */
const meta = {
  ident: "typosquat-uses",
  desc: "repository reference resembles a popular repository",
} as const;

/** @hime5 fu4-rules.typosquat-uses.squat */
interface Squat {
  readonly slug: string;
  readonly annotation: string;
}

const squat = (ref: RepoRef): Option.Option<Squat> =>
  Option.flatMap(refSlug(ref), (slug) => {
    const normalized = Str.toLowerCase(slug.full);
    return Option.map(firstSquat(normalized)(Str.toLowerCase(slug.owner)), (found) => ({
      slug: slug.full,
      annotation: `${normalized} ${found}`,
    }));
  });

const base =
  (target: UsesTarget) =>
  (level: Confidence, annotation: string): FindingDraft =>
    pipe(
      finding(meta),
      severity(SEVERITY.high),
      persona(PERSONA.regular),
      confidence(level),
      at(target.grip),
      at(target.at(annotation)),
    );

const offline = (target: UsesTarget, found: Squat): Drafts => [
  pipe(
    base(target)(SEVERITY.low, found.annotation),
    tip("run with `zizmor: { online: true }` to check whether this repository actually exists"),
  ),
];

const checked =
  (target: UsesTarget, found: Squat) =>
  (exists: boolean): Drafts => {
    if (exists) {
      return [base(target)(SEVERITY.high, `${found.annotation} and resolves to a live repository`)];
    }
    return [base(target)(SEVERITY.low, `${found.annotation} (currently unregistered)`)];
  };

const check = (target: UsesTarget, context: OutsideContext): Produced =>
  Option.match(squat(target.ref), {
    onNone: (): Produced => [],
    onSome: (found) =>
      Option.match(context.github, {
        onNone: (): Produced => offline(target, found),
        onSome: (github) =>
          asking(
            target,
            github,
          )((client) => Effect.map(client.exists(found.slug), checked(target, found))),
      }),
  });

const step = stepTargetCheck(check);

/** @hime5 fu4-rules.typosquat-uses.audit */
export const typosquatUses: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  step,
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
  preCommitRepo: repoTargetCheck(check),
};

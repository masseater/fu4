import type { NamedRef } from "@r_masseater/fu4-github-client/lookups";
import { Array as Arr, Effect, Option, pipe } from "effect";

import type { OutsideAudit } from "#/auditing/index.ts";
import { annotated, finding, withKeys, withinText } from "#/findings/index.ts";
import type { FindingDraft, SymbolicLocation } from "#/findings/index.ts";
import { draftsIf, needsOnline, onlineCheck, unlessLocked } from "#/online/index.ts";
import { repoTargetCheck, reusableTargetCheck, stepTargetCheck } from "#/targets/index.ts";
import type { UsesTarget } from "#/targets/index.ts";
import { refSlug, symbolicRef } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.rules.ref-confusion-meta */
const meta = {
  ident: "ref-confusion",
  desc: "git ref for action with ambiguous ref type",
} as const;

/** @hime5 fu4-zizmor-audits.rules.ref-confusion-annotation */
const ANNOTATION = "uses a ref that's provided by both the branch and tag namespaces";

const located = (target: UsesTarget): SymbolicLocation => {
  if (target.kind === "repo") {
    return pipe(target.location, withKeys("rev"), withinText(target.raw), annotated(ANNOTATION));
  }
  if (target.kind === "reusable") {
    return annotated(ANNOTATION)(target.location);
  }
  return pipe(target.location, withKeys("uses"), annotated(ANNOTATION));
};

const draft = (target: UsesTarget): FindingDraft => finding(meta)(located(target));

const named =
  (name: string) =>
  (refs: readonly NamedRef[]): boolean =>
    pipe(
      refs,
      Arr.some((ref) => ref.name === name),
    );

const check = onlineCheck((target) => Option.all([refSlug(target.ref), symbolicRef(target.ref)]))(
  ({ client, found: [slug, name], target }) =>
    Effect.map(client.refs(slug.full), ({ branches, tags }) =>
      draftsIf(draft(target))(named(name)(branches) && named(name)(tags)),
    ),
);

const step = stepTargetCheck(check);

/** @hime5 fu4-zizmor-audits.rules.ref-confusion-audit */
export const refConfusion: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step: unlessLocked(step),
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
  preCommitRepo: repoTargetCheck(check),
};

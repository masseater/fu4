import { Effect, Option, pipe } from "effect";

import type { OutsideAudit, OutsideContext, Produced } from "#/audit-workflows/audit.ts";
import { PERSONA, SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { FindingDraft } from "#/audit-workflows/finding-model.ts";
import { at, atPath, confidence, finding, persona, severity } from "#/audit-workflows/finding.ts";
import { longestTag } from "#/audit-workflows/github-refs.ts";
import { hidden, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import { draftsIf, withGitHub } from "#/audit-workflows/online.ts";
import { reusableTargetCheck, stepTargetCheck } from "#/audit-workflows/uses-targets.ts";
import type { UsesTarget } from "#/audit-workflows/uses-targets.ts";
import { commitRef } from "#/audit-workflows/uses.ts";

/** @hime5 fu4-rules.stale-action-refs.meta */
const meta = {
  ident: "stale-action-refs",
  desc: "commit hash does not point to a Git tag",
} as const;

const draft = (target: UsesTarget): FindingDraft =>
  pipe(
    finding(meta),
    confidence(SEVERITY.high),
    severity(SEVERITY.low),
    persona(PERSONA.pedantic),
    at(hidden(target.location)),
    atPath(target.location, primary, withKeys("uses"), withinText(target.raw)),
  );

const check = (target: UsesTarget, context: OutsideContext): Produced =>
  Option.match(commitRef(target.ref), {
    onNone: (): Produced => [],
    onSome: (commit) =>
      withGitHub(context)((client) =>
        Effect.map(longestTag(client)(target.ref)(commit), (tag) =>
          draftsIf(draft(target))(Option.isNone(tag)),
        ),
      ),
  });

const step = stepTargetCheck(check);

/** @hime5 fu4-rules.stale-action-refs.audit */
export const staleActionRefs: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  step,
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
};

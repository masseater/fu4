import { Effect, Option, pipe } from "effect";

import type { OutsideAudit } from "#/auditing/index.ts";
import {
  PERSONA,
  SEVERITY,
  at,
  atPath,
  confidence,
  finding,
  hidden,
  persona,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { FindingDraft } from "#/findings/index.ts";
import { draftsIf, longestTag, needsOnline, onlineCheck } from "#/online/index.ts";
import { reusableTargetCheck, stepTargetCheck } from "#/targets/index.ts";
import type { UsesTarget } from "#/targets/index.ts";
import { commitRef } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.rules.stale-action-refs-meta */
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

const check = onlineCheck((target) => commitRef(target.ref))(({ client, found: commit, target }) =>
  Effect.map(longestTag(client)(target.ref)(commit), (tag) =>
    draftsIf(draft(target))(Option.isNone(tag)),
  ),
);

const step = stepTargetCheck(check);

/** @hime5 fu4-zizmor-audits.rules.stale-action-refs-audit */
export const staleActionRefs: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step,
  compositeStep: step,
  reusableJob: reusableTargetCheck(check),
};

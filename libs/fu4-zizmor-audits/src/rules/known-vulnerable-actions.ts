import type { Advisory } from "@r_masseater/fu4-github-client/model";
import { Array as Arr, Effect, Option, pipe } from "effect";

import type { Drafts, OutsideAudit } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  atPath,
  confidence,
  primary,
  severity,
  singleDraft,
  withKeys,
  withUrl,
} from "#/findings/index.ts";
import type { Severity } from "#/findings/index.ts";
import { needsOnline, onlineCheck, versionOf } from "#/online/index.ts";
import { stepTargetCheck } from "#/targets/index.ts";
import type { UsesTarget } from "#/targets/index.ts";
import { refSlug } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.rules.known-vulnerable-actions-meta */
const meta = {
  ident: "known-vulnerable-actions",
  desc: "action has a known vulnerability",
} as const;

const severityOf = (advisory: Advisory): Severity => {
  if (advisory.severity === "LOW") {
    return SEVERITY.low;
  }
  if (advisory.severity === "MODERATE") {
    return SEVERITY.medium;
  }
  return SEVERITY.high;
};

const draftOf =
  (target: UsesTarget) =>
  (advisory: Advisory): Drafts =>
    singleDraft(
      meta,
      confidence(SEVERITY.high),
      severity(severityOf(advisory)),
      atPath(
        target.location,
        primary,
        withKeys("uses"),
        withUrl(`https://github.com/advisories/${advisory.id}`),
        annotated(advisory.id),
      ),
    );

const check = onlineCheck((target) => refSlug(target.ref))(({
  client,
  found: slug,
  target,
  context,
}) => {
  const advisoriesOf = Option.match({
    onNone: () => Effect.succeed<readonly Advisory[]>([]),
    onSome: client.advisories(slug.full),
  });
  return versionOf(client)(target.ref, slug.full).pipe(
    Effect.flatMap(advisoriesOf),
    Effect.map((advisories) =>
      pipe(
        advisories,
        Arr.filter((advisory) => !context.config.knownVulnerableAllow.has(advisory.id)),
        Arr.flatMap(draftOf(target)),
      ),
    ),
  );
});

const step = stepTargetCheck(check);

/** @hime5 fu4-zizmor-audits.rules.known-vulnerable-actions-audit */
export const knownVulnerableActions: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step,
  compositeStep: step,
};

import { Array as Arr, Effect, Option, pipe } from "effect";

import type { Drafts, OutsideAudit } from "#/audit-workflows/audit.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { Severity } from "#/audit-workflows/finding-model.ts";
import { atPath, confidence, severity, singleDraft } from "#/audit-workflows/finding.ts";
import { versionOf } from "#/audit-workflows/github-refs.ts";
import type { Advisory } from "#/audit-workflows/github.ts";
import { annotated, primary, withKeys, withUrl } from "#/audit-workflows/location.ts";
import { needsOnline, onlineCheck } from "#/audit-workflows/online.ts";
import { stepTargetCheck } from "#/audit-workflows/uses-targets.ts";
import type { UsesTarget } from "#/audit-workflows/uses-targets.ts";
import { refSlug } from "#/audit-workflows/uses.ts";

/** @hime5 fu4-rules.known-vulnerable-actions.meta */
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

/** @hime5 fu4-rules.known-vulnerable-actions.audit */
export const knownVulnerableActions: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step,
  compositeStep: step,
};

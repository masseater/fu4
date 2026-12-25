import { Option } from "effect";

import type { OutsideAudit } from "#/audit-workflows/audit.ts";
import { unlessLocked } from "#/audit-workflows/lock.ts";
import { needsOnline, onlineCheck } from "#/audit-workflows/online.ts";
import { reusableTargetCheck, stepTargetCheck } from "#/audit-workflows/uses-targets.ts";
import { commitRef, refSlug } from "#/audit-workflows/uses.ts";

import { audited, meta } from "./ref-version-mismatch-drafts.ts";
import { commentState } from "./ref-version-mismatch-parts.ts";

const check = onlineCheck((target) =>
  Option.all([refSlug(target.ref), commitRef(target.ref), commentState(target)]),
)(({ client, found: [slug, commit, state], target }) =>
  audited({ target, client, slug: slug.full, commit })(state),
);

const steps = stepTargetCheck(check);

/** @hime5 fu4-rules.ref-version-mismatch.audit */
export const refVersionMismatch: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step: unlessLocked(steps),
  compositeStep: steps,
  reusableJob: reusableTargetCheck(check),
};

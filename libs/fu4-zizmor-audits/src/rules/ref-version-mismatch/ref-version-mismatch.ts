import { Option } from "effect";

import type { OutsideAudit } from "#/auditing/index.ts";
import { needsOnline, onlineCheck, unlessLocked } from "#/online/index.ts";
import { reusableTargetCheck, stepTargetCheck } from "#/targets/index.ts";
import { commitRef, refSlug } from "#/uses/index.ts";

import { audited, meta } from "./drafts.ts";
import { commentState } from "./parts.ts";

const check = onlineCheck((target) =>
  Option.all([refSlug(target.ref), commitRef(target.ref), commentState(target)]),
)(({ client, found: [slug, commit, state], target }) =>
  audited({ target, client, slug: slug.full, commit })(state),
);

const steps = stepTargetCheck(check);

/** @hime5 fu4-zizmor-audits.ref-version-mismatch.audit */
export const refVersionMismatch: OutsideAudit = {
  ...meta,
  readsOtherFiles: true,
  needs: needsOnline,
  step: unlessLocked(steps),
  compositeStep: steps,
  reusableJob: reusableTargetCheck(check),
};

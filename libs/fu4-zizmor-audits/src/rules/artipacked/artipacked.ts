import { Array as Arr, Option, Order, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  persona,
  primary,
  severity,
} from "#/findings/index.ts";
import type { Severity } from "#/findings/index.ts";
import { compositeSteps, stepView, stepsOf } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

import { checkoutOf, isVulnerableUpload } from "./steps.ts";

/** @hime5 fu4-zizmor-audits.artipacked.meta */
const meta = {
  ident: "artipacked",
  desc: "credential persistence through GitHub Actions artifacts",
} as const;

const severityOf = (modern: Option.Option<boolean>, noUploads: boolean): Severity => {
  if (Option.contains(modern, true)) {
    if (noUploads) {
      return SEVERITY.low;
    }
    return SEVERITY.medium;
  }
  if (noUploads) {
    return SEVERITY.medium;
  }
  return SEVERITY.high;
};

const before = (left: readonly number[], right: readonly number[]): boolean =>
  Order.isLessThan(Arr.makeOrder(Order.Number))(left, right);

const draftsOf = (steps: readonly StepView[]): Drafts => {
  const checkouts = pipe(steps, Arr.flatMap(checkoutOf));
  const uploads = pipe(steps, Arr.filter(isVulnerableUpload));
  if (Arr.isReadonlyArrayEmpty(uploads)) {
    return pipe(
      checkouts,
      Arr.map((checkout) =>
        pipe(
          finding(meta),
          severity(severityOf(checkout.modern, true)),
          confidence(SEVERITY.low),
          persona(checkout.persona),
          atPath(
            checkout.step.location,
            primary,
            annotated("does not set persist-credentials: false"),
          ),
        ),
      ),
    );
  }
  return pipe(
    checkouts,
    Arr.flatMap((checkout) =>
      pipe(
        uploads,
        Arr.filter((upload) => before(checkout.step.order, upload.order)),
        Arr.map((upload) =>
          pipe(
            finding(meta),
            severity(severityOf(checkout.modern, false)),
            confidence(SEVERITY.high),
            persona(checkout.persona),
            atPath(
              checkout.step.location,
              primary,
              annotated("does not set persist-credentials: false"),
            ),
            at(annotated("may leak the credentials persisted above")(upload.location)),
          ),
        ),
      ),
    ),
  );
};

/** @hime5 fu4-zizmor-audits.artipacked.audit */
export const artipacked: Audit = {
  ...meta,
  action: (action) => draftsOf(Option.getOrElse(compositeSteps(action), () => [])),
  normalJob: (job) => draftsOf(Arr.map(stepsOf(job), stepView)),
};

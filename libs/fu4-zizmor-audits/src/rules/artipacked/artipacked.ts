import { Array as Arr, Option, Order, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { annotated, at, atPath, finding, primary } from "#/findings/index.ts";
import { compositeSteps, stepView, stepsOf } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

import { isVulnerableUpload, persistsCredentials } from "./steps.ts";

/** @hime5 fu4-zizmor-audits.artipacked.meta */
const meta = {
  ident: "artipacked",
  desc: "credential persistence through GitHub Actions artifacts",
} as const;

const before = (left: readonly number[], right: readonly number[]): boolean =>
  Order.isLessThan(Arr.makeOrder(Order.Number))(left, right);

const draftsOf = (steps: readonly StepView[]): Drafts => {
  const checkouts = pipe(steps, Arr.filter(persistsCredentials));
  const uploads = pipe(steps, Arr.filter(isVulnerableUpload));
  if (Arr.isReadonlyArrayEmpty(uploads)) {
    return pipe(
      checkouts,
      Arr.map((checkout) =>
        pipe(
          finding(meta),
          atPath(checkout.location, primary, annotated("does not set persist-credentials: false")),
        ),
      ),
    );
  }
  return pipe(
    checkouts,
    Arr.flatMap((checkout) =>
      pipe(
        uploads,
        Arr.filter((upload) => before(checkout.order, upload.order)),
        Arr.map((upload) =>
          pipe(
            finding(meta),
            atPath(
              checkout.location,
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

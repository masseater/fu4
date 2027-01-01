import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { configurable, field, usageOf } from "#/coordinates/index.ts";
import type { ControlOrigin, Usage } from "#/coordinates/index.ts";
import {
  annotated,
  at,
  atPath,
  finding,
  hidden,
  primary,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.dangerous-checkout-meta */
const meta = { ident: "dangerous-checkout", desc: "unsafe Git checkout" } as const;

/** @hime5 fu4-zizmor-audits.rules.enables-annotation */
const ENABLES = "enables unsafe checkouts here";

/** @hime5 fu4-zizmor-audits.rules.may-enable-annotation */
const MAY_ENABLE = "may enable unsafe checkouts here";

/** @hime5 fu4-zizmor-audits.rules.unsafe-checkout-input */
const UNSAFE_CHECKOUT = configurable("actions/checkout")(
  field("opt-in")("allow-unsafe-pr-checkout")({ type: "boolean" })(false),
);

/** @hime5 fu4-zizmor-audits.rules.single-origin */
const SINGLE = 1;

const soleOrigin = (origins: readonly ControlOrigin[]): Option.Option<ControlOrigin> =>
  pipe(
    Arr.head(origins),
    Option.filter(() => origins.length === SINGLE),
  );

const annotationOf = (usage: Usage): Option.Option<string> => {
  if (usage.type === "enabled") {
    return Option.some(ENABLES);
  }
  if (usage.type === "conditional") {
    return pipe(
      soleOrigin(usage.origins),
      Option.filter((origin) => origin.type === "input"),
      Option.map(() => MAY_ENABLE),
    );
  }
  return Option.none();
};

const checkoutFindings = (step: StepView): Drafts => {
  const { body } = step;
  if (!isRepositoryBody(body)) {
    return [];
  }
  return pipe(
    usageOf(UNSAFE_CHECKOUT)(step),
    Option.flatMap(annotationOf),
    Option.map((annotation) =>
      pipe(
        finding(meta),
        at(hidden(step.location)),
        atPath(
          step.location,
          withKeys("uses"),
          withinText(body.uses.raw),
          annotated("this checkout"),
        ),
        atPath(
          step.location,
          primary,
          withKeys("with", "allow-unsafe-pr-checkout"),
          annotated(annotation),
        ),
      ),
    ),
    Option.toArray,
  );
};

/** @hime5 fu4-zizmor-audits.rules.dangerous-checkout-audit */
export const dangerousCheckout: Audit = {
  ...meta,
  step: checkoutFindings,
  compositeStep: checkoutFindings,
};

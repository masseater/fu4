import { soleOf } from "@r_masseater/fu4-rule-kit/sole";
import { Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { annotated, finding, withKeys } from "#/findings/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

import { TOGGLE, configurable, field, usageOf } from "./coordinates/index.ts";
import type { Usage } from "./coordinates/index.ts";

/** @hime5 fu4-zizmor-audits.rules.dangerous-checkout-meta */
const meta = { ident: "dangerous-checkout", desc: "unsafe Git checkout" } as const;

/** @hime5 fu4-zizmor-audits.rules.enables-annotation */
const ENABLES = "enables unsafe checkouts here";

/** @hime5 fu4-zizmor-audits.rules.may-enable-annotation */
const MAY_ENABLE = "may enable unsafe checkouts here";

/** @hime5 fu4-zizmor-audits.rules.unsafe-checkout-input */
const UNSAFE_CHECKOUT = configurable("actions/checkout")(
  field(TOGGLE.optIn)("allow-unsafe-pr-checkout")({ type: "boolean" })(false),
);

const annotationOf = (usage: Usage): Option.Option<string> => {
  if (usage.type === "enabled") {
    return Option.some(ENABLES);
  }
  if (usage.type === "conditional") {
    return pipe(
      soleOf(usage.origins),
      Option.filter((origin) => origin.type === "input"),
      Option.map(() => MAY_ENABLE),
    );
  }
  return Option.none();
};

const checkoutFindings = (step: StepView): Drafts => {
  if (!isRepositoryBody(step.body)) {
    return [];
  }
  return pipe(
    usageOf(UNSAFE_CHECKOUT)(step),
    Option.flatMap(annotationOf),
    Option.map((annotation) =>
      finding(meta)(
        pipe(step.location, withKeys("with", "allow-unsafe-pr-checkout"), annotated(annotation)),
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

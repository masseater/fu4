import { asPattern, childOf, matchesPattern } from "@r_masseater/fu4-expression-tree/contexts";
import type { ContextExpr } from "@r_masseater/fu4-expression-tree/nodes";
import { Array as Arr, Option, pipe } from "effect";

import { CAPABILITY, capabilityOf, expandsToStaticValues } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

const isSecret = childOf("secrets");

const isMatrix = childOf("matrix");

/** @hime5 fu4-zizmor-audits.template-injection.safe */
const SAFE = Arr.map(["needs.*.result", "steps.*.outcome", "steps.*.conclusion"], matchesPattern);

const isSafe = (context: ContextExpr): boolean =>
  isSecret(context) ||
  pipe(
    SAFE,
    Arr.some((test) => test(context)),
  );

const expandsFreely = (context: ContextExpr, { matrix }: StepView): boolean => {
  if (isMatrix(context)) {
    return Option.exists(matrix, (each) => !expandsToStaticValues(each)(context));
  }
  return !isSafe(context);
};

export const isInjectable =
  (view: StepView) =>
  (context: ContextExpr): boolean =>
    pipe(
      asPattern(context),
      Option.flatMap(capabilityOf),
      Option.match({
        onNone: () => expandsFreely(context, view),
        onSome: (capability) => capability !== CAPABILITY.fixed,
      }),
    );

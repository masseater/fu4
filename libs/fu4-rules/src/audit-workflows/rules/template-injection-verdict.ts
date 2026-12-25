import { Array as Arr, Option, pipe } from "effect";

import { capabilityOf } from "#/audit-workflows/capabilities.ts";
import { PERSONA, SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { Confidence, Persona, Severity } from "#/audit-workflows/finding-model.ts";
import { expandsToStaticValues } from "#/audit-workflows/matrix.ts";
import type { StepView } from "#/audit-workflows/step.ts";
import { asPattern, childOf, matchesPattern, singleTail } from "#/expression-tree/index.ts";
import type { ContextExpr } from "#/expression-tree/index.ts";

/** @hime5 fu4-rules.template-injection-verdict.verdict */
export type Verdict = readonly [Severity, Confidence, Persona];

const isSecret = childOf("secrets");

const isInput = childOf("inputs");

const isEnv = childOf("env");

const isGithub = childOf("github");

const isMatrix = childOf("matrix");

/** @hime5 fu4-rules.template-injection-verdict.safe */
const SAFE = Arr.map(["needs.*.result", "steps.*.outcome", "steps.*.conclusion"], matchesPattern);

/** @hime5 fu4-rules.template-injection-verdict.unknown */
const UNKNOWN: Verdict = [SEVERITY.informational, SEVERITY.low, PERSONA.regular];

const isSafe = (context: ContextExpr): boolean =>
  pipe(
    SAFE,
    Arr.some((test) => test(context)),
  );

const envVerdict = (context: ContextExpr, view: StepView): Verdict => {
  if (view.envIsStatic(context)) {
    return [SEVERITY.low, SEVERITY.high, PERSONA.pedantic];
  }
  return [SEVERITY.low, SEVERITY.high, PERSONA.regular];
};

const controlledVerdict = (capability: string): Verdict => {
  if (capability === "structured") {
    return [SEVERITY.medium, SEVERITY.high, PERSONA.regular];
  }
  return [SEVERITY.high, SEVERITY.high, PERSONA.regular];
};

const inputVerdict = (context: ContextExpr, view: StepView): Verdict =>
  pipe(
    singleTail(context),
    Option.flatMap(view.getInput),
    Option.match({
      onNone: (): Verdict => [SEVERITY.low, SEVERITY.low, PERSONA.regular],
      onSome: (capability): Verdict => {
        if (capability === "fixed") {
          return [SEVERITY.low, SEVERITY.high, PERSONA.pedantic];
        }
        if (capability === "structured") {
          return [SEVERITY.medium, SEVERITY.high, PERSONA.regular];
        }
        return [SEVERITY.high, SEVERITY.high, PERSONA.regular];
      },
    }),
  );

/** @hime5 fu4-rules.template-injection-verdict.judge */
type Judge = (context: ContextExpr, view: StepView) => Option.Option<Verdict>;

const matrixVerdict: Judge = (context, view) =>
  pipe(
    view.matrix,
    Option.filter((matrix) => !expandsToStaticValues(matrix)(context)),
    Option.map((): Verdict => [SEVERITY.medium, SEVERITY.medium, PERSONA.regular]),
  );

/** @hime5 fu4-rules.template-injection-verdict.judges */
const JUDGES: readonly (readonly [(context: ContextExpr) => boolean, Judge])[] = [
  [
    (context): boolean => isSecret(context) || isSafe(context),
    (): Option.Option<Verdict> => Option.none(),
  ],
  [isInput, (context, view): Option.Option<Verdict> => Option.some(inputVerdict(context, view))],
  [isEnv, (context, view): Option.Option<Verdict> => Option.some(envVerdict(context, view))],
  [
    isGithub,
    (): Option.Option<Verdict> => Option.some([SEVERITY.high, SEVERITY.high, PERSONA.regular]),
  ],
  [isMatrix, matrixVerdict],
];

const unknownVerdict: Judge = (context, view) =>
  pipe(
    JUDGES,
    Arr.findFirst(([matches]) => matches(context)),
    Option.match({
      onNone: () => Option.some(UNKNOWN),
      onSome: ([, judge]) => judge(context, view),
    }),
  );

export const classify =
  (view: StepView) =>
  (context: ContextExpr): Option.Option<Verdict> =>
    Option.match(asPattern(context), {
      onNone: () => Option.some(UNKNOWN),
      onSome: (pattern) =>
        Option.match(capabilityOf(pattern), {
          onNone: () => unknownVerdict(context, view),
          onSome: (capability) => {
            if (capability === "fixed") {
              return Option.none();
            }
            return Option.some(controlledVerdict(capability));
          },
        }),
    });

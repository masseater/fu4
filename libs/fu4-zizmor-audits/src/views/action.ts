import type { ContextExpr } from "@r_masseater/fu4-expression-tree/model";
import { RUNS_KIND } from "@r_masseater/fu4-workflow-model/action";
import type { ActionStepModel } from "@r_masseater/fu4-zizmor-documents/action";
import type { ActionInput } from "@r_masseater/fu4-zizmor-documents/input";
import type { If } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import { Array as Arr, Option, pipe } from "effect";

import { envIsStatic, keepsRunning } from "#/expressions/index.ts";
import { annotated, rootLocation, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";

import { bodyOf, withGrip } from "./step.ts";
import type { StepView } from "./step.ts";

export const actionLocation = (_action: ActionInput): SymbolicLocation =>
  rootLocation("this action");

export const dockerLocation = (action: ActionInput): SymbolicLocation =>
  withKeys("runs")(annotated("this Docker action")(actionLocation(action)));

const compositeLocation = (action: ActionInput, index: number): SymbolicLocation =>
  withKeys("runs", "steps", index)(annotated("this step")(actionLocation(action)));

const shellOf = (
  location: SymbolicLocation,
  model: ActionStepModel,
): Option.Option<readonly [string, SymbolicLocation]> => {
  if (model.body.type !== "run" || model.body.shell.type !== "literal") {
    return Option.none();
  }
  return Option.some([
    model.body.shell.value,
    annotated("shell defined here")(withKeys("shell")(location)),
  ] as const);
};

const compositeView = (action: ActionInput, model: ActionStepModel, index: number): StepView => {
  const location = compositeLocation(action, index);
  return {
    kind: "composite",
    input: action,
    document: action.document,
    order: [index],
    name: model.name,
    id: model.id,
    if: model.if,
    env: model.env,
    body: bodyOf(model.body),
    location,
    locationWithGrip: withGrip(model)(location),
    matrix: Option.none(),
    envIsStatic: (context: ContextExpr) => envIsStatic(context)([model.env]),
    shell: () => shellOf(location, model),
    getInput: (name: string) =>
      Option.liftPredicate("arbitrary" as const, () => action.model.inputs.includes(name)),
    job: Option.none(),
    action: Option.some(action),
    index,
  };
};

export const compositeSteps = (action: ActionInput): Option.Option<readonly StepView[]> => {
  const { runs } = action.model;
  if (runs.type !== RUNS_KIND.composite) {
    return Option.none();
  }
  return Option.some(
    pipe(
      runs.steps,
      Arr.flatMap((model, index) => {
        if (keepsRunning(model.if)) {
          return [compositeView(action, model, index)];
        }
        return [];
      }),
    ),
  );
};

export const actionConditions = (
  action: ActionInput,
): readonly (readonly [If, SymbolicLocation])[] =>
  compositeSteps(action).pipe(
    Option.getOrElse(() => []),
    Arr.flatMap((step) =>
      step.if.pipe(
        Option.toArray,
        Arr.map((condition) => [condition, step.location] as const),
      ),
    ),
  );

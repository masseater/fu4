import type { UpdateModel } from "@r_masseater/fu4-zizmor-documents/dependabot";
import type { DependabotInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, pipe } from "effect";

import { annotated, rootLocation, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";

/** @hime5 fu4-zizmor-audits.views.update-view */
export interface UpdateView {
  readonly index: number;
  readonly model: UpdateModel;
  readonly input: DependabotInput;
}

export const updatesOf = (input: DependabotInput): readonly UpdateView[] =>
  pipe(
    input.model.updates,
    Arr.map((model, index) => ({ index, model, input })),
  );

export const updateLocation = (update: UpdateView): SymbolicLocation =>
  annotated("this update rule")(withKeys("updates", update.index)(rootLocation("this config")));

export const updateLocationWithGrip = (update: UpdateView): SymbolicLocation =>
  annotated("this ecosystem")(withKeys("package-ecosystem")(updateLocation(update)));

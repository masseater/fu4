import type { DependabotInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, pipe } from "effect";

import { annotated, rootLocation, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";

/** @hime5 fu4-zizmor-audits.views.update-view */
export interface UpdateView {
  readonly index: number;
  readonly input: DependabotInput;
}

export const updatesOf = (input: DependabotInput): readonly UpdateView[] =>
  pipe(
    input.model.updates,
    Arr.map((_update, index) => ({ index, input })),
  );

export const updateLocation = (update: UpdateView): SymbolicLocation =>
  annotated("this update rule")(withKeys("updates", update.index)(rootLocation("this config")));

export const updateLocationWithGrip = (update: UpdateView): SymbolicLocation =>
  annotated("this ecosystem")(withKeys("package-ecosystem")(updateLocation(update)));

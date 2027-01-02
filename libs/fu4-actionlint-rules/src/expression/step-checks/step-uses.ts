import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { actionOf } from "@r_masseater/fu4-workflow-model/visiting";
import type { Step } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Option, pipe } from "effect";

export const usesOf = (step: Step): Option.Option<Text> =>
  pipe(
    actionOf(step),
    Option.flatMap(({ uses }) => Option.fromNullishOr(uses)),
  );

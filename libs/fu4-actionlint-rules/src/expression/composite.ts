import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import { loose, strict } from "@r_masseater/fu4-expression-checker/value-types";
import type { Composite } from "@r_masseater/fu4-workflow-model/documents";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import { Option } from "effect";

import type { ExprEnv } from "./expression-text/index.ts";
import { checkStrings } from "./expression-text/index.ts";
import { stringProps } from "./outputs.ts";

export const compositeVars = ({
  inputs,
}: Composite): Pick<ContextTypes, "inputs" | "matrix" | "needs" | "steps"> => ({
  inputs: Option.some(stringProps(inputs)),
  matrix: Option.some(loose()),
  needs: Option.some(loose()),
  steps: Option.some(strict()),
});

export const checkOutputs =
  (env: ExprEnv): Check<Composite> =>
  ({ outputs }) =>
    checkStrings(env)(outputs, "outputs.<output_id>.value");

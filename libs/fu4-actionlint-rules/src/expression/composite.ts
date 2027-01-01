import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import { STRING, loose, strict } from "@r_masseater/fu4-expression-checker/types";
import type { Composite } from "@r_masseater/fu4-workflow-model/documents";
import { Option, Record as Rec } from "effect";

import type { ExprEnv } from "./env.ts";
import { checkStrings } from "./strings.ts";

export const compositeVars = ({
  inputs,
}: Composite): Pick<ContextTypes, "inputs" | "matrix" | "needs" | "steps"> => ({
  inputs: Option.some(strict(Rec.fromIterableWith(inputs, (name) => [name, STRING]))),
  matrix: Option.some(loose()),
  needs: Option.some(loose()),
  steps: Option.some(strict()),
});

export const checkOutputs =
  (env: ExprEnv) =>
  ({ outputs }: Composite): void => {
    checkStrings(env)(outputs, "outputs.<output_id>.value");
  };

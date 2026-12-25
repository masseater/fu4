import { Option, Record as Rec } from "effect";

import { STRING, loose, strict } from "#/expression/index.ts";
import type { Composite } from "#/workflow/index.ts";

import type { ExprEnv, Vars } from "./env.ts";
import { checkStrings } from "./strings.ts";

export const compositeVars = ({
  inputs,
}: Composite): Pick<Vars, "inputs" | "matrix" | "needs" | "steps"> => ({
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

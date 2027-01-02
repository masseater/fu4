import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";

import type { ExprEnv } from "#/expression/expression-text/index.ts";

export type EventVars = Pick<ContextTypes, "inputs" | "dispatchInputs" | "secrets">;

export const withEventVars =
  (env: ExprEnv) =>
  (vars: EventVars): ExprEnv => ({
    ...env,
    types: () => ({ ...env.types(), ...vars }),
  });

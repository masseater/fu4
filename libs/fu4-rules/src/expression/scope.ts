import type { Option } from "effect";

import type { Expr } from "#/expression/ast.ts";
import type { ExprType } from "#/expression/types.ts";

import type { SpecialFunctions } from "./availability.ts";

/** @hime5 fu4-rules.expression-scope.type-env */
export interface TypeEnv {
  readonly vars: Readonly<Record<string, ExprType>>;
  readonly contexts: readonly string[];
  readonly functions: readonly string[];
  readonly special: SpecialFunctions;
  readonly configVars: Option.Option<readonly string[]>;
}

/** @hime5 fu4-rules.expression-scope.scope */
export interface Scope {
  readonly env: TypeEnv;
  readonly fail: (expr: Expr, message: string) => void;
  readonly check: (expr: Expr) => ExprType;
}

/** @hime5 fu4-rules.expression-scope.config-name */
export const CONFIG_NAME = "the fu4 section of vite.config.ts";

/** @hime5 fu4-rules.expression-scope.availability-docs */
export const AVAILABILITY_DOCS =
  "see https://docs.github.com/en/actions/learn-github-actions/contexts#context-availability for more details";

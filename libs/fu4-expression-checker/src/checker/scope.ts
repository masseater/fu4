import type { Option } from "effect";

import type { SpecialFunctions } from "#/availability/index.ts";
import type { Expr } from "#/syntax/index.ts";
import type { ExprType } from "#/value-types/index.ts";

/** @hime5 fu4-expression-checker.checker.type-env */
export interface TypeEnv {
  readonly vars: Readonly<Record<string, ExprType>>;
  readonly contexts: readonly string[];
  readonly functions: readonly string[];
  readonly special: SpecialFunctions;
  readonly untrusted: boolean;
  readonly configVars: Option.Option<readonly string[]>;
}

/** @hime5 fu4-expression-checker.checker.call */
export interface Call {
  readonly expr: Expr;
  readonly callee: string;
  readonly args: readonly Expr[];
}

/** @hime5 fu4-expression-checker.checker.scope */
export interface Scope {
  readonly env: TypeEnv;
  readonly fail: (expr: Expr, message: string) => void;
  readonly check: (expr: Expr) => ExprType;
}

/** @hime5 fu4-expression-checker.checker.config-name */
export const CONFIG_NAME = "the fu4 section of vite.config.ts";

/** @hime5 fu4-expression-checker.checker.availability-docs */
export const AVAILABILITY_DOCS =
  "see https://docs.github.com/en/actions/learn-github-actions/contexts#context-availability for more details";

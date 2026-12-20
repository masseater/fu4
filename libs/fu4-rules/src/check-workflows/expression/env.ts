import type { Position } from "@r_masseater/fu4";
import type { Option } from "effect";

import type { Fail } from "#/check-workflows/workflow-rule.ts";
import type { ExprType, ObjectType } from "#/expression/index.ts";

/** @hime5 fu4-rules.env.vars */
export interface Vars {
  readonly matrix: Option.Option<ObjectType>;
  readonly steps: Option.Option<ObjectType>;
  readonly needs: Option.Option<ObjectType>;
  readonly secrets: Option.Option<ObjectType>;
  readonly inputs: Option.Option<ObjectType>;
  readonly dispatchInputs: Option.Option<ObjectType>;
  readonly jobs: Option.Option<ObjectType>;
}

/** @hime5 fu4-rules.env.expr-env */
export interface ExprEnv {
  readonly fail: Fail;
  readonly configVars: Option.Option<readonly string[]>;
  readonly vars: () => Vars;
}

/** @hime5 fu4-rules.env.typed */
export interface Typed extends Position {
  readonly type: ExprType;
}

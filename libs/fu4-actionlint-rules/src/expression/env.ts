import type { ExprType, ObjectType } from "@r_masseater/fu4-expression-checker/types";
import type { Place } from "@r_masseater/fu4-workflow-model/places";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import type { Option } from "effect";

import type { Callees } from "#/callees/index.ts";

import type { Locate } from "./locate.ts";

/** @hime5 fu4-actionlint-rules.expression.vars */
export interface Vars {
  readonly matrix: Option.Option<ObjectType>;
  readonly steps: Option.Option<ObjectType>;
  readonly needs: Option.Option<ObjectType>;
  readonly secrets: Option.Option<ObjectType>;
  readonly inputs: Option.Option<ObjectType>;
  readonly dispatchInputs: Option.Option<ObjectType>;
  readonly jobs: Option.Option<ObjectType>;
}

/** @hime5 fu4-actionlint-rules.expression.expr-env */
export interface ExprEnv {
  readonly fail: Fail;
  readonly locate: Locate;
  readonly configVars: Option.Option<readonly string[]>;
  readonly callees: Callees;
  readonly vars: () => Vars;
}

/** @hime5 fu4-actionlint-rules.expression.typed */
export interface Typed extends Place {
  readonly type: ExprType;
}

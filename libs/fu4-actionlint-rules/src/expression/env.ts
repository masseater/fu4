import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import type { ExprType } from "@r_masseater/fu4-expression-checker/types";
import type { Place } from "@r_masseater/fu4-workflow-model/places";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import type { Option } from "effect";

import type { Callees } from "#/callees/index.ts";

import type { Locate } from "./locate.ts";

/** @hime5 fu4-actionlint-rules.expression.expr-env */
export interface ExprEnv {
  readonly fail: Fail;
  readonly locate: Locate;
  readonly configVars: Option.Option<readonly string[]>;
  readonly callees: Callees;
  readonly types: () => ContextTypes;
}

/** @hime5 fu4-actionlint-rules.expression.typed */
export interface Typed extends Place {
  readonly type: ExprType;
}

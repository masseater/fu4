import type { AvailabilityKey } from "@r_masseater/fu4-expression-checker/availability";
import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import type { Place } from "@r_masseater/fu4-workflow-model/places";
import type { Option } from "effect";

import type { Callees } from "#/callees/index.ts";

import type { Locate } from "./locate.ts";

/** @hime5 fu4-actionlint-rules.expression.expr-env */
export interface ExprEnv {
  readonly locate: Locate;
  readonly configVars: Option.Option<readonly string[]>;
  readonly callees: Callees;
  readonly types: () => ContextTypes;
}

/** @hime5 fu4-actionlint-rules.expression.typed */
export interface Typed extends Place {
  readonly type: ExprType;
}

/** @hime5 fu4-actionlint-rules.expression.key */
export type Key = AvailabilityKey | "";

export type Maybe<Value> = Value | undefined;

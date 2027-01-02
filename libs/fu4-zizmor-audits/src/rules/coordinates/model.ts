import type { UsesPattern, Version } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-audits.coordinates.field-origin */
export const FIELD_ORIGIN = { default: "default", input: "input" } as const;

export type FieldOrigin = (typeof FIELD_ORIGIN)[keyof typeof FIELD_ORIGIN];

/** @hime5 fu4-zizmor-audits.coordinates.control-origin */
export type ControlOrigin =
  | { readonly type: FieldOrigin; readonly field: string }
  | { readonly type: "uses-ref" }
  | { readonly type: "with-expression" };

/** @hime5 fu4-zizmor-audits.coordinates.verdict */
export type Verdict = "satisfied" | "not-satisfied" | "conditional";

/** @hime5 fu4-zizmor-audits.coordinates.control-evaluation */
export interface ControlEvaluation {
  readonly verdict: Verdict;
  readonly origins: readonly ControlOrigin[];
}

/** @hime5 fu4-zizmor-audits.coordinates.field-type */
export type FieldType =
  | { readonly type: "boolean" }
  | { readonly type: "free-string" }
  | { readonly type: "exact"; readonly items: readonly string[] };

/** @hime5 fu4-zizmor-audits.coordinates.toggle */
export const TOGGLE = { optIn: "opt-in", optOut: "opt-out" } as const;

export type Toggle = (typeof TOGGLE)[keyof typeof TOGGLE];

/** @hime5 fu4-zizmor-audits.coordinates.control-expr */
export type ControlExpr =
  | { readonly type: "version-less-than"; readonly version: Version }
  | {
      readonly type: "field";
      readonly toggle: Toggle;
      readonly field: string;
      readonly fieldType: FieldType;
      readonly satisfiedByDefault: boolean;
    }
  | { readonly type: "all"; readonly exprs: readonly ControlExpr[] }
  | { readonly type: "any"; readonly exprs: readonly ControlExpr[] }
  | { readonly type: "not"; readonly expr: ControlExpr };

/** @hime5 fu4-zizmor-audits.coordinates.coordinate */
export type Coordinate =
  | { readonly type: "configurable"; readonly pattern: UsesPattern; readonly control: ControlExpr }
  | { readonly type: "fixed"; readonly pattern: UsesPattern };

/** @hime5 fu4-zizmor-audits.coordinates.usage */
export type Usage =
  | { readonly type: "enabled"; readonly origins: readonly ControlOrigin[] }
  | { readonly type: "conditional"; readonly origins: readonly ControlOrigin[] }
  | { readonly type: "always" };

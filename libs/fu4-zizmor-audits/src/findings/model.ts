import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import type { Document, Point, Route } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import type { Option } from "effect";

import type { Subfeature } from "#/subfeature/index.ts";

/** @hime5 fu4-zizmor-audits.findings.persona-by-name */
export const PERSONA = { auditor: "auditor", pedantic: "pedantic", regular: "regular" } as const;

export type Persona = (typeof PERSONA)[keyof typeof PERSONA];

/** @hime5 fu4-zizmor-audits.findings.severity-by-name */
export const SEVERITY = {
  informational: "informational",
  low: "low",
  medium: "medium",
  high: "high",
} as const;

export type Severity = (typeof SEVERITY)[keyof typeof SEVERITY];

export type Confidence = Exclude<Severity, "informational">;

/** @hime5 fu4-zizmor-audits.findings.feature-kind */
export type FeatureKind =
  | { readonly type: "normal" }
  | { readonly type: "subfeature"; readonly subfeature: Subfeature }
  | { readonly type: "key-only" };

/** @hime5 fu4-zizmor-audits.findings.location-kind */
export type LocationKind = "primary" | "related" | "hidden";

/** @hime5 fu4-zizmor-audits.findings.symbolic-location */
export interface SymbolicLocation {
  readonly annotation: string;
  readonly link: Option.Option<string>;
  readonly route: Route;
  readonly feature: FeatureKind;
  readonly kind: LocationKind;
}

/** @hime5 fu4-zizmor-audits.findings.comment */
export interface Comment {
  readonly raw: string;
  readonly start: Point;
  readonly offset: number;
}

/** @hime5 fu4-zizmor-audits.findings.concrete-feature */
export interface ConcreteFeature {
  readonly start: Point;
  readonly end: Point;
  readonly startOffset: number;
  readonly endOffset: number;
  readonly text: string;
  readonly comments: readonly Comment[];
}

/** @hime5 fu4-zizmor-audits.findings.location */
export interface Location {
  readonly symbolic: SymbolicLocation;
  readonly concrete: ConcreteFeature;
}

export type Edit = NonNullable<Parameters<RuleContext["report"]>[0]["fix"]>;

/** @hime5 fu4-zizmor-audits.findings.fixer */
export type Fixer = (document: Document) => Option.Option<Edit>;

/** @hime5 fu4-zizmor-audits.findings.finding-draft */
export interface FindingDraft {
  readonly ident: string;
  readonly desc: string;
  readonly url: string;
  readonly severity: Severity;
  readonly confidence: Confidence;
  readonly persona: Persona;
  readonly locations: readonly SymbolicLocation[];
  readonly rawLocations: readonly Location[];
  readonly tip: Option.Option<string>;
  readonly fix: Option.Option<Fixer>;
}

/** @hime5 fu4-zizmor-audits.findings.finding */
export interface Finding {
  readonly ident: string;
  readonly desc: string;
  readonly url: string;
  readonly severity: Severity;
  readonly confidence: Confidence;
  readonly persona: Persona;
  readonly locations: readonly Location[];
  readonly tip: Option.Option<string>;
  readonly fix: Option.Option<Edit>;
}

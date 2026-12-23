import type { Option } from "effect";

import type { Subfeature } from "#/subfeature/index.ts";
import type { Document, Point, Route } from "#/yamlpath/index.ts";

/** @hime5 fu4-rules.finding-model.persona-by-name */
export const PERSONA = { auditor: "auditor", pedantic: "pedantic", regular: "regular" } as const;

export const PERSONAS = [PERSONA.auditor, PERSONA.pedantic, PERSONA.regular] as const;

export type Persona = (typeof PERSONAS)[number];

/** @hime5 fu4-rules.finding-model.severity-by-name */
export const SEVERITY = {
  informational: "informational",
  low: "low",
  medium: "medium",
  high: "high",
} as const;

export const SEVERITIES = [
  SEVERITY.informational,
  SEVERITY.low,
  SEVERITY.medium,
  SEVERITY.high,
] as const;

export type Severity = (typeof SEVERITIES)[number];

export type Confidence = Exclude<Severity, "informational">;

/** @hime5 fu4-rules.finding-model.feature-kind */
export type FeatureKind =
  | { readonly type: "normal" }
  | { readonly type: "subfeature"; readonly subfeature: Subfeature }
  | { readonly type: "key-only" };

/** @hime5 fu4-rules.finding-model.location-kind */
export type LocationKind = "primary" | "related" | "hidden";

/** @hime5 fu4-rules.finding-model.symbolic-location */
export interface SymbolicLocation {
  readonly annotation: string;
  readonly link: Option.Option<string>;
  readonly route: Route;
  readonly feature: FeatureKind;
  readonly kind: LocationKind;
}

/** @hime5 fu4-rules.finding-model.comment */
export interface Comment {
  readonly raw: string;
  readonly start: Point;
  readonly offset: number;
}

/** @hime5 fu4-rules.finding-model.concrete-feature */
export interface ConcreteFeature {
  readonly start: Point;
  readonly end: Point;
  readonly startOffset: number;
  readonly endOffset: number;
  readonly text: string;
  readonly comments: readonly Comment[];
}

/** @hime5 fu4-rules.finding-model.location */
export interface Location {
  readonly symbolic: SymbolicLocation;
  readonly concrete: ConcreteFeature;
}

/** @hime5 fu4-rules.finding-model.edit */
export interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/** @hime5 fu4-rules.finding-model.fixer */
export type Fixer = (document: Document) => Option.Option<Edit>;

/** @hime5 fu4-rules.finding-model.finding-draft */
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

/** @hime5 fu4-rules.finding-model.finding */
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
  readonly ignored: boolean;
}

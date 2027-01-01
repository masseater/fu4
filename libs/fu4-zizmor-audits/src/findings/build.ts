import type { RuleContext, Source } from "@r_masseater/fu4-rule-kit/engine";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import type { Document } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { concretize } from "./location.ts";
import { PERSONA, SEVERITY } from "./model.ts";
import type {
  ConcreteFeature,
  Confidence,
  Finding,
  FindingDraft,
  Location,
  Persona,
  Severity,
  SymbolicLocation,
} from "./model.ts";

/** @hime5 fu4-zizmor-audits.findings.audit-meta */
export interface AuditMeta {
  readonly ident: string;
  readonly desc: string;
}

export const finding = (meta: AuditMeta): FindingDraft => ({
  ident: meta.ident,
  desc: meta.desc,
  url: `https://docs.zizmor.sh/audits/#${meta.ident}`,
  severity: SEVERITY.low,
  confidence: SEVERITY.low,
  persona: PERSONA.regular,
  locations: [],
  rawLocations: [],
  tip: Option.none(),
  fix: Option.none(),
});

export const singleDraft = (
  meta: AuditMeta,
  ...steps: readonly ((draft: FindingDraft) => FindingDraft)[]
): readonly FindingDraft[] => [Arr.reduce(steps, finding(meta), (draft, step) => step(draft))];

export const severity =
  (value: Severity) =>
  (draft: FindingDraft): FindingDraft => ({ ...draft, severity: value });

export const confidence =
  (value: Confidence) =>
  (draft: FindingDraft): FindingDraft => ({ ...draft, confidence: value });

export const persona =
  (value: Persona) =>
  (draft: FindingDraft): FindingDraft => ({ ...draft, persona: value });

export const tip =
  (value: string) =>
  (draft: FindingDraft): FindingDraft => ({ ...draft, tip: Option.some(value) });

export const at =
  (...locations: readonly SymbolicLocation[]) =>
  (draft: FindingDraft): FindingDraft => ({
    ...draft,
    locations: [...draft.locations, ...locations],
  });

export const atPath =
  (
    location: SymbolicLocation,
    ...refinements: readonly ((each: SymbolicLocation) => SymbolicLocation)[]
  ) =>
  (draft: FindingDraft): FindingDraft => {
    let current = location;
    for (const refine of refinements) {
      current = refine(current);
    }
    return at(current)(draft);
  };

export const atRaw =
  (location: Location) =>
  (draft: FindingDraft): FindingDraft => ({
    ...draft,
    rawLocations: [...draft.rawLocations, location],
  });

/** @hime5 fu4-zizmor-audits.findings.single */
const SINGLE = 1;

const asPrimary = (only: Location): Location => ({
  ...only,
  symbolic: { ...only.symbolic, kind: "primary" },
});

const finished =
  (document: Document, draft: FindingDraft) =>
  (locations: readonly Location[]): Finding => ({
    ...draft,
    fix: pipe(
      draft.fix,
      Option.flatMap((fix) => fix(document)),
    ),
    locations,
  });

const withPrimary = (
  locations: readonly Location[],
): Result.Result<readonly Location[], string> => {
  if (locations.length === SINGLE) {
    return Result.succeed(pipe(locations, Arr.map(asPrimary)));
  }
  if (
    !pipe(
      locations,
      Arr.some((each) => each.symbolic.kind === "primary"),
    )
  ) {
    return Result.fail("API misuse: at least one location must be marked with primary()");
  }
  return Result.succeed(locations);
};

export const build =
  (document: Document) =>
  (draft: FindingDraft): Finding =>
    pipe(
      draft.locations,
      Arr.map(concretize(document)),
      Result.all,
      Result.map((locations) => [...locations, ...draft.rawLocations]),
      Result.flatMap(withPrimary),
      Result.map(finished(document, draft)),
      Result.getOrThrowWith((reason) => new Error(reason)),
    );

const primaryLocation = (found: Finding): Location =>
  Option.getOrThrow(Arr.findFirst(found.locations, (each) => each.symbolic.kind === "primary"));

const message = (found: Finding): string => {
  const location = primaryLocation(found);
  const base = Option.match(
    Option.liftPredicate(location.symbolic.annotation, (text) => Str.isNonEmpty(text)),
    {
      onNone: () => found.desc,
      onSome: (annotation) => `${found.desc}: ${annotation}`,
    },
  );
  const withTip = Option.match(found.tip, {
    onNone: () => base,
    onSome: (text) => `${base}. ${text}`,
  });
  return `${withTip} (${Option.getOrElse(location.symbolic.link, () => found.url)})`;
};

type Report = Parameters<RuleContext["report"]>[0];

const lengthOnLine = ({
  start,
  end,
  startOffset,
  endOffset,
}: ConcreteFeature): Option.Option<number> =>
  Option.liftPredicate(endOffset - startOffset, () => start.row === end.row);

export const reportOf =
  (source: Source) =>
  (found: Finding): Report => {
    const { concrete } = primaryLocation(found);
    return {
      ...source.positionOf(concrete.startOffset),
      message: message(found),
      ...optional("length")(lengthOnLine(concrete)),
      ...optional("fix")(found.fix),
    };
  };

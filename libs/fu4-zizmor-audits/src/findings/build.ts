import type { RuleContext, Source } from "@r_masseater/fu4-rule-kit/engine";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import type { Document } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import { Option, Result, String as Str, pipe } from "effect";

import { concretize } from "./location.ts";
import type {
  ConcreteFeature,
  Finding,
  FindingDraft,
  Location,
  SymbolicLocation,
} from "./model.ts";

/** @hime5 fu4-zizmor-audits.findings.audit-meta */
export interface AuditMeta {
  readonly ident: string;
  readonly desc: string;
}

export const auditUrl = (ident: string): string => `https://docs.zizmor.sh/audits/#${ident}`;

export const finding =
  (meta: AuditMeta) =>
  (location: SymbolicLocation | Location): FindingDraft => ({
    ident: meta.ident,
    desc: meta.desc,
    url: auditUrl(meta.ident),
    location,
    tip: Option.none(),
    fix: Option.none(),
  });

export const tip =
  (value: string) =>
  (draft: FindingDraft): FindingDraft => ({ ...draft, tip: Option.some(value) });

const located = (
  document: Document,
  location: SymbolicLocation | Location,
): Result.Result<Location, string> => {
  if ("concrete" in location) {
    return Result.succeed(location);
  }
  return concretize(document)(location);
};

const finished =
  (document: Document, draft: FindingDraft) =>
  (location: Location): Finding => ({
    ...draft,
    fix: pipe(
      draft.fix,
      Option.flatMap((fix) => fix(document)),
    ),
    location,
  });

export const build =
  (document: Document) =>
  (draft: FindingDraft): Finding =>
    pipe(
      located(document, draft.location),
      Result.map(finished(document, draft)),
      Result.getOrThrowWith((reason) => new Error(reason)),
    );

const message = (found: Finding): string => {
  const { location } = found;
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
    const { concrete } = found.location;
    return {
      ...source.positionOf(concrete.startOffset),
      message: message(found),
      ...optional("length")(lengthOnLine(concrete)),
      ...optional("fix")(found.fix),
    };
  };

import { Array as Arr, pipe } from "effect";

import type { Audit } from "#/audit-workflows/audit.ts";
import type { FindingDraft } from "#/audit-workflows/finding-model.ts";
import {
  atRaw,
  confidence,
  finding,
  fixedBy,
  persona,
  SEVERITY,
  severity,
} from "#/audit-workflows/finding.ts";
import type { AuditInput } from "#/audit-workflows/input-model.ts";
import {
  annotated,
  primary,
  rootLocation,
  subfeatureLocation,
} from "#/audit-workflows/location.ts";
import { parsedFenced, supportsTemplates } from "#/audit-workflows/raw.ts";
import { subfeatureOf } from "#/subfeature/index.ts";

import { constantFix, exprAnnotations } from "./obfuscation-expressions.ts";
import type { Annotation } from "./obfuscation-expressions.ts";
import { meta, step } from "./obfuscation-uses.ts";

const annotate =
  (input: AuditInput, start: number) =>
  (draft: FindingDraft, [annotation, origin, level]: Annotation): FindingDraft => {
    const symbolic = pipe(rootLocation(annotation), annotated(annotation), primary);
    const location = subfeatureLocation(input.document)(
      symbolic,
      subfeatureOf(start + origin.start)(origin.raw),
    );
    return pipe(draft, persona(level), atRaw(location));
  };

/** @hime5 fu4-rules.obfuscation.audit */
export const obfuscation: Audit = {
  ...meta,
  step,
  compositeStep: step,
  raw: (input) => {
    if (!supportsTemplates(input)) {
      return [];
    }
    return Arr.flatMap(parsedFenced(input), (span) => {
      const annotations = exprAnnotations(span.parsed);
      if (Arr.isReadonlyArrayEmpty(annotations)) {
        return [];
      }
      const base = pipe(finding(meta), confidence(SEVERITY.high), severity(SEVERITY.low));
      const found = Arr.reduce(annotations, base, annotate(input, span.start));
      return [fixedBy(constantFix(span))(found)];
    });
  },
};

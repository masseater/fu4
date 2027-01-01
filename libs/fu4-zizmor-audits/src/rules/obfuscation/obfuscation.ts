import type { AuditInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { parsedFenced, supportsTemplates } from "#/expressions/index.ts";
import {
  annotated,
  atRaw,
  finding,
  fixedBy,
  primary,
  rootLocation,
  subfeatureLocation,
} from "#/findings/index.ts";
import type { FindingDraft } from "#/findings/index.ts";
import { subfeatureOf } from "#/subfeature/index.ts";

import { constantFix, exprAnnotations } from "./expressions.ts";
import type { Annotation } from "./expressions.ts";
import { meta, step } from "./uses.ts";

const annotate =
  (input: AuditInput, start: number) =>
  (draft: FindingDraft, [annotation, origin]: Annotation): FindingDraft => {
    const symbolic = pipe(rootLocation(annotation), annotated(annotation), primary);
    const location = subfeatureLocation(input.document)(
      symbolic,
      subfeatureOf(start + origin.start)(origin.raw),
    );
    return atRaw(location)(draft);
  };

/** @hime5 fu4-zizmor-audits.obfuscation.audit */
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
      const found = Arr.reduce(annotations, finding(meta), annotate(input, span.start));
      return [fixedBy(constantFix(span))(found)];
    });
  },
};

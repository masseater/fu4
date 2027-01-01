import type { AuditInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { parsedFenced, supportsTemplates } from "#/expressions/index.ts";
import { finding, fixedBy, rootLocation, subfeatureLocation } from "#/findings/index.ts";
import type { Location } from "#/findings/index.ts";
import { subfeatureOf } from "#/subfeature/index.ts";

import { constantFix, exprAnnotations } from "./expressions.ts";
import type { Annotation } from "./expressions.ts";
import { meta, step } from "./uses.ts";

const annotatedAt =
  (input: AuditInput, start: number) =>
  ([annotation, origin]: Annotation): Location =>
    subfeatureLocation(input.document)(
      rootLocation(annotation),
      subfeatureOf(start + origin.start)(origin.raw),
    );

/** @hime5 fu4-zizmor-audits.obfuscation.audit */
export const obfuscation: Audit = {
  ...meta,
  step,
  compositeStep: step,
  raw: (input) => {
    if (!supportsTemplates(input)) {
      return [];
    }
    return Arr.flatMap(parsedFenced(input), (span) =>
      pipe(
        Arr.head(exprAnnotations(span.parsed)),
        Option.map(annotatedAt(input, span.start)),
        Option.map((location) => fixedBy(constantFix(span))(finding(meta)(location))),
        Option.toArray,
      ),
    );
  },
};

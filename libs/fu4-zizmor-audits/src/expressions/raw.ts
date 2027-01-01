import type { Spanned } from "@r_masseater/fu4-expression-tree/model";
import type { AuditInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Option, pipe } from "effect";

import { annotated, primary, rootLocation, spanFeature } from "#/findings/index.ts";
import type { Location } from "#/findings/index.ts";

import { fencedInRoute, parseBare } from "./extract.ts";

/** @hime5 fu4-zizmor-audits.expressions.parsed-fenced */
export interface ParsedFenced {
  readonly parsed: Spanned;
  readonly start: number;
  readonly end: number;
}

export const supportsTemplates = (input: AuditInput): boolean =>
  input.kind === "workflow" || input.kind === "action";

/** @hime5 fu4-zizmor-audits.expressions.known */
const known = new WeakMap<AuditInput, readonly ParsedFenced[]>();

const parseFenced = (input: AuditInput): readonly ParsedFenced[] =>
  pipe(
    fencedInRoute(input.document)([]),
    Arr.flatMap((fenced) =>
      pipe(
        parseBare(fenced.expr.raw),
        Option.map((parsed) => ({ parsed, start: fenced.start, end: fenced.end })),
        Option.toArray,
      ),
    ),
  );

export const parsedFenced = (input: AuditInput): readonly ParsedFenced[] =>
  known.getOrInsertComputed(input, parseFenced);

export const spanLocation =
  (input: AuditInput) =>
  (annotation: string) =>
  (span: ParsedFenced): Location => ({
    symbolic: primary(annotated(annotation)(rootLocation(annotation))),
    concrete: spanFeature(input.document)(span),
  });

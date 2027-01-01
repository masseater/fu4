import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { endOf } from "@r_masseater/fu4-rule-kit/yamlpath";
import {
  featureComments,
  pointOf,
  queryExact,
  queryKeyOnly,
  queryPretty,
  wholeLines,
  withLeadingWhitespace,
} from "@r_masseater/fu4-zizmor-documents/yamlpath";
import type { Component, Document } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { locateWithin, subfeature, subfeatureOf } from "#/subfeature/index.ts";
import type { Subfeature } from "#/subfeature/index.ts";

import type { Comment, ConcreteFeature, Location, SymbolicLocation } from "./model.ts";

/** @hime5 fu4-zizmor-audits.findings.hash */
const HASH = "#";

export const rootLocation = (annotation: string): SymbolicLocation => ({
  annotation,
  link: Option.none(),
  route: [],
  feature: { type: "normal" },
  kind: "related",
});

export const withKeys =
  (...keys: readonly Component[]) =>
  (location: SymbolicLocation): SymbolicLocation => ({
    ...location,
    link: Option.none(),
    route: [...location.route, ...keys],
    feature: { type: "normal" },
  });

export const annotated =
  (annotation: string) =>
  (location: SymbolicLocation): SymbolicLocation => ({ ...location, annotation });

export const withSubfeature =
  (part: Subfeature) =>
  (location: SymbolicLocation): SymbolicLocation => ({
    ...location,
    feature: { type: "subfeature", subfeature: part },
  });

export const withinText = (text: string): ((location: SymbolicLocation) => SymbolicLocation) =>
  withSubfeature(subfeature(text));

export const withinAt =
  (start: number) =>
  (text: string): ((location: SymbolicLocation) => SymbolicLocation) =>
    withSubfeature(subfeatureOf(start)(text));

export const keyOnly = (location: SymbolicLocation): SymbolicLocation => ({
  ...location,
  feature: { type: "key-only" },
});

export const withUrl =
  (url: string) =>
  (location: SymbolicLocation): SymbolicLocation => ({ ...location, link: Option.some(url) });

export const primary = (location: SymbolicLocation): SymbolicLocation => ({
  ...location,
  kind: "primary",
});

export const hidden = (location: SymbolicLocation): SymbolicLocation => ({
  ...location,
  kind: "hidden",
});

const commentOf =
  (document: Document) =>
  (node: SyntaxNode): Comment => ({
    raw: node.text,
    start: pointOf(document)(node.start),
    offset: node.start,
  });

const concrete =
  (document: Document) =>
  (
    feature: SyntaxNode,
    span: { readonly start: number; readonly end: number },
    text: string,
  ): ConcreteFeature => ({
    start: pointOf(document)(span.start),
    end: pointOf(document)(span.end),
    startOffset: span.start,
    endOffset: span.end,
    text,
    comments: Arr.map(featureComments(document)(feature), commentOf(document)),
  });

const located = (
  document: Document,
  location: SymbolicLocation,
): Result.Result<ConcreteFeature, string> => {
  const { feature } = location;
  if (feature.type === "subfeature") {
    return Result.flatMap(queryExact(document)(location.route), (found) =>
      found.pipe(
        Result.fromOption(
          () => `failed to extract exact feature for symbolic location: ${location.annotation}`,
        ),
        Result.flatMap((node) =>
          locateWithin(feature.subfeature)(node.text).pipe(
            Result.fromOption(() => "failed to locate subfeature"),
            Result.map((span) =>
              concrete(document)(
                node,
                { start: span.start + node.start, end: span.end + node.start },
                node.text,
              ),
            ),
          ),
        ),
      ),
    );
  }
  if (feature.type === "key-only") {
    return Result.map(queryKeyOnly(document)(location.route), (node) =>
      concrete(document)(node, node, node.text),
    );
  }
  return Result.map(queryPretty(document)(location.route), (node) =>
    concrete(document)(
      node,
      { start: node.start, end: endOf(node) },
      withLeadingWhitespace(document)(node),
    ),
  );
};

export const concretize =
  (document: Document) =>
  (location: SymbolicLocation): Result.Result<Location, string> =>
    Result.map(located(document, location), (found) => ({ symbolic: location, concrete: found }));

const stripHash = (raw: string): string => {
  if (Str.startsWith(HASH)(raw)) {
    return Str.slice(HASH.length)(raw);
  }
  return raw;
};

export const isMeaningful = (comment: Comment): boolean =>
  Str.isNonEmpty(Str.trim(stripHash(comment.raw)));

/** @hime5 fu4-zizmor-audits.findings.newline */
const NEWLINE = "\n";

const lineComment =
  (document: Document) =>
  (line: string, lineStart: number): readonly Comment[] =>
    pipe(
      Str.indexOf(HASH)(line),
      Option.map((index) => ({
        raw: Str.trimEnd(Str.slice(index)(line)),
        start: pointOf(document)(lineStart + index),
        offset: lineStart + index,
      })),
      Option.toArray,
    );

const lineComments =
  (document: Document) =>
  (span: { readonly start: number; readonly end: number }): readonly Comment[] => {
    const { start, end } = wholeLines(document)(span);
    const [, comments] = pipe(
      Str.slice(start, end)(document.text),
      Str.split(NEWLINE),
      Arr.mapAccum(start, (lineStart, line) => [
        lineStart + line.length + NEWLINE.length,
        lineComment(document)(line, lineStart),
      ]),
    );
    return Arr.flatten(comments);
  };

export const spanFeature =
  (document: Document) =>
  (span: { readonly start: number; readonly end: number }): ConcreteFeature => ({
    start: pointOf(document)(span.start),
    end: pointOf(document)(span.end),
    startOffset: span.start,
    endOffset: span.end,
    text: Str.slice(span.start, span.end)(document.text),
    comments: lineComments(document)(span),
  });

export const subfeatureLocation =
  (document: Document) =>
  (symbolic: SymbolicLocation, part: Subfeature): Location => ({
    symbolic,
    concrete: locateWithin(part)(document.text).pipe(Option.getOrThrow, spanFeature(document)),
  });

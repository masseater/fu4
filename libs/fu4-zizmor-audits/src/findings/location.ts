import { endOf } from "@r_masseater/fu4-rule-kit/yamlpath";
import {
  featureComments,
  pointOf,
  queryExact,
  queryKeyOnly,
  queryPretty,
} from "@r_masseater/fu4-zizmor-documents/yamlpath";
import type { Component, Document, Route } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import { Array as Arr, Option, Result } from "effect";

import { locateWithin, subfeature, subfeatureOf } from "#/subfeature/index.ts";
import type { Subfeature } from "#/subfeature/index.ts";

import type { Comment, ConcreteFeature, Location, SymbolicLocation } from "./model.ts";

export const rootLocation = (annotation: string): SymbolicLocation => ({
  annotation,
  link: Option.none(),
  route: [],
  feature: { type: "normal" },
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

export const spanFeature =
  (document: Document) =>
  (span: { readonly start: number; readonly end: number }): ConcreteFeature => ({
    start: pointOf(document)(span.start),
    end: pointOf(document)(span.end),
    startOffset: span.start,
    endOffset: span.end,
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
              spanFeature(document)({
                start: span.start + node.start,
                end: span.end + node.start,
              }),
            ),
          ),
        ),
      ),
    );
  }
  if (feature.type === "key-only") {
    return Result.map(queryKeyOnly(document)(location.route), spanFeature(document));
  }
  return Result.map(queryPretty(document)(location.route), (node) =>
    spanFeature(document)({ start: node.start, end: endOf(node) }),
  );
};

export const concretize =
  (document: Document) =>
  (location: SymbolicLocation): Result.Result<Location, string> =>
    Result.map(located(document, location), (found) => ({ symbolic: location, concrete: found }));

export const commentsAt =
  (document: Document) =>
  (route: Route): Result.Result<readonly Comment[], string> =>
    Result.map(queryPretty(document)(route), (found) =>
      Arr.map(featureComments(document)(found), (node) => ({ raw: node.text, offset: node.start })),
    );

export const subfeatureLocation =
  (document: Document) =>
  (symbolic: SymbolicLocation, part: Subfeature): Location => ({
    symbolic,
    concrete: locateWithin(part)(document.text).pipe(Option.getOrThrow, spanFeature(document)),
  });

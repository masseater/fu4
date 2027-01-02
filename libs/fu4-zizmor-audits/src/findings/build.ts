import type { Document } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import { Option, Result, pipe } from "effect";

import { concretize } from "./location.ts";
import type { Finding, FindingDraft, Location, SymbolicLocation } from "./model.ts";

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

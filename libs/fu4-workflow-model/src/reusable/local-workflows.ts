import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { Option, Result, String as Str, pipe } from "effect";

import { containsExpression } from "#/expression-text/index.ts";
import { projectLookup } from "#/project-lookup/index.ts";
import { localPath } from "#/uses/index.ts";

import type { ReusableMetadata } from "./reusable-model.ts";
import { reusableOf } from "./reusable.ts";

/** @hime5 fu4-workflow-model.reusable.found */
export type Found = Result.Result<ReusableMetadata, string>;

const unreadable = (spec: string, relative: string): Found =>
  Result.fail(
    `could not read reusable workflow file for ${quote(spec)}: open ${relative}: no such file or directory`,
  );

const load = (project: Project, spec: string, relative: string): Found =>
  Option.match(project.parse(relative), {
    onNone: () => unreadable(spec, relative),
    onSome: (source) =>
      Result.mapError(
        reusableOf(source),
        (message) =>
          `error while parsing reusable workflow ${quote(spec)}: ${Str.replaceAll("\n", " ")(message)}`,
      ),
  });

export const findReusable = projectLookup(
  (project) =>
    (spec): Option.Option<Found> =>
      pipe(
        localPath(spec),
        Option.filter(() => !containsExpression(spec)),
        Option.map((relative) => load(project, spec, relative)),
      ),
);

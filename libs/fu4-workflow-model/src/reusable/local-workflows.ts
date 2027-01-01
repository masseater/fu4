import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import { projectCache } from "@r_masseater/fu4-rule-kit/project-cache";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { localPath } from "@r_masseater/fu4-rule-kit/uses";
import { Option, Result, String as Str, pipe } from "effect";

import { containsExpression } from "#/expression-text/index.ts";

import type { ReusableMetadata } from "./reusable-model.ts";
import { reusableOf } from "./reusable.ts";

/** @hime5 fu4-workflow-model.reusable.found */
export type Found = Result.Result<ReusableMetadata, string>;

/** @hime5 fu4-workflow-model.reusable.reusables */
const reusables = projectCache<Option.Option<Found>>();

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

export const findReusable =
  (project: Project) =>
  (spec: string): Option.Option<Found> => {
    const relative = Option.filter(localPath(spec), () => !containsExpression(spec));
    if (Option.isNone(relative)) {
      return Option.none();
    }
    const hit = reusables.get(project)(spec);
    if (Option.isSome(hit)) {
      return hit.value;
    }
    const loaded = Option.some(load(project, spec, relative.value));
    reusables.set(project)(
      spec,
      pipe(
        loaded,
        Option.filter((found) => Result.isSuccess(found)),
      ),
    );
    return loaded;
  };

export const skipReusable =
  (project: Project) =>
  (spec: string): void => {
    reusables.set(project)(spec, Option.none());
  };

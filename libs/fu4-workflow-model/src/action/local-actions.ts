import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { projectLookup } from "#/project-lookup/index.ts";
import { localPath } from "#/uses/index.ts";

import { decodeAction } from "./decode.ts";
import type { ActionMetadata } from "./types.ts";

/** @hime5 fu4-workflow-model.action.local-action */
export interface LocalAction {
  readonly metadata: ActionMetadata;
  readonly directory: string;
  readonly metadataPath: string;
  readonly hasFile: (file: string) => boolean;
}

/** @hime5 fu4-workflow-model.action.loaded */
export type Loaded = Option.Option<Result.Result<LocalAction, string>>;

/** @hime5 fu4-workflow-model.action.metadata-files */
const FILES: readonly string[] = ["action.yaml", "action.yml"];

/** @hime5 fu4-workflow-model.action.parent-segment */
const PARENT = "..";

/** @hime5 fu4-workflow-model.action.skipped-segments */
const SKIPPED: readonly string[] = ["", "."];

const cleanJoin = (relative: string): string => {
  const parts: string[] = [];
  for (const part of Str.split("/")(relative)) {
    if (part === PARENT) {
      parts.pop();
    } else if (!Arr.contains(SKIPPED, part)) {
      parts.push(part);
    }
  }
  return Arr.join(parts, "/");
};

export const joinPath =
  (dir: string) =>
  (file: string): string => {
    if (Str.isEmpty(dir)) {
      return file;
    }
    return `${dir}/${file}`;
  };

const loadFrom = (project: Project, inRoot: string): Loaded => {
  const directory = joinPath(project.root)(inRoot);
  return pipe(
    FILES,
    Arr.findFirst((file) =>
      Option.map(project.parse(joinPath(inRoot)(file)), (source) => ({ source, file })),
    ),
    Option.map(({ source, file }) =>
      Result.mapBoth(decodeAction(source), {
        onFailure: (message) =>
          `could not parse action metadata in ${quote(directory)}: ${message}`,
        onSuccess: (metadata): LocalAction => ({
          metadata,
          directory,
          metadataPath: joinPath(directory)(file),
          hasFile: (named) => project.exists(cleanJoin(joinPath(inRoot)(named))),
        }),
      }),
    ),
  );
};

export const findAction = projectLookup(
  (project) =>
    (spec): Loaded =>
      Option.flatMap(localPath(spec), (relative) => loadFrom(project, cleanJoin(relative))),
);

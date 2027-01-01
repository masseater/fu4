import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import { projectCache } from "@r_masseater/fu4-rule-kit/project-cache";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { localPath } from "@r_masseater/fu4-rule-kit/uses";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { decodeAction } from "./decode.ts";
import type { ActionMetadata } from "./types.ts";

/** @hime5 fu4-workflow-model.action.local-action */
export interface LocalAction {
  readonly metadata: ActionMetadata;
  readonly dir: string;
  readonly shown: string;
  readonly file: string;
  readonly cached: boolean;
}

/** @hime5 fu4-workflow-model.action.loaded */
export type Loaded = Option.Option<Result.Result<LocalAction, string>>;

/** @hime5 fu4-workflow-model.action.metadata-files */
const FILES: readonly string[] = ["action.yaml", "action.yml"];

/** @hime5 fu4-workflow-model.action.parent-segment */
const PARENT = "..";

/** @hime5 fu4-workflow-model.action.skipped-segments */
const SKIPPED: readonly string[] = ["", "."];

/** @hime5 fu4-workflow-model.action.cache */
const actions = projectCache<Option.Option<LocalAction>>();

export const cleanJoin = (relative: string): string => {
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

const load = (project: Project, dir: string): Loaded => {
  const shown = joinPath(project.root)(dir);
  return pipe(
    FILES,
    Arr.findFirst((file) =>
      Option.map(project.parse(joinPath(dir)(file)), (source) => ({ source, file })),
    ),
    Option.map(({ source, file }) =>
      Result.mapBoth(decodeAction(source), {
        onFailure: (message) => `could not parse action metadata in ${quote(shown)}: ${message}`,
        onSuccess: (metadata): LocalAction => ({ metadata, dir, shown, file, cached: false }),
      }),
    ),
  );
};

export const findAction =
  (project: Project) =>
  (spec: string): Loaded => {
    const relative = localPath(spec);
    if (Option.isNone(relative)) {
      return Option.none();
    }
    const hit = actions.get(project)(spec);
    if (Option.isSome(hit)) {
      return pipe(
        hit.value,
        Option.map((action) => Result.succeed({ ...action, cached: true })),
      );
    }
    const loaded = load(project, cleanJoin(relative.value));
    actions.set(project)(spec, pipe(loaded, Option.flatMap(Result.getSuccess)));
    return loaded;
  };

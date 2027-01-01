import type { mergeOutcomes, installAll } from "@r_masseater/vpa";
import { checkNative } from "@r_masseater/vpa-lintframe/addon";
import { Array as Arr, Effect, pipe } from "effect";

import type { ReadFile, ActiveRule, NativeRule } from "#/config/index.ts";

import { documentOf } from "./documents.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

/** @stability experimental */
export const nativeFindings = (
  root: string,
  files: readonly ReadFile[],
  rules: readonly ActiveRule<NativeRule>[],
): Effect.Effect<readonly Finding[], ToolError> => {
  if (Arr.isReadonlyArrayEmpty(rules)) {
    return Effect.succeed([]);
  }
  return checkNative({
    root,
    files: pipe(
      files,
      Arr.map(({ path, source }) => ({ path, text: source.text })),
    ),
    read: { documents: pipe(files, Arr.map(documentOf)) },
  })(rules).pipe(Effect.map(({ findings }) => findings));
};

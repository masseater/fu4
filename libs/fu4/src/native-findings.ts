import type { mergeOutcomes, installAll } from "@r_masseater/vpa";
import type { defineLinter } from "@r_masseater/vpa-lintframe";
import { checkNative, encodeInput } from "@r_masseater/vpa-lintframe/addon";
import { Array as Arr, Effect, pipe } from "effect";

import type { InputKind, Source } from "#/config/index.ts";
import { documentOf } from "#/native-read.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

type ActiveRule<Given> = Omit<
  Effect.Success<ReturnType<ReturnType<typeof defineLinter>["resolve"]>>[number],
  "rule"
> &
  Readonly<{ rule: Given }>;

type NativeRule = Parameters<ReturnType<typeof checkNative>>[0]["rule"];

/** @hime5 fu4.native-findings.read-file */
export interface ReadFile {
  readonly path: string;
  readonly kind: InputKind;
  readonly source: Source;
}

/** @stability experimental */
export const nativeFindings = (
  root: string,
  files: readonly ReadFile[],
  rules: readonly ActiveRule<NativeRule>[],
): Effect.Effect<readonly Finding[], ToolError> =>
  encodeInput({
    root,
    files: pipe(
      files,
      Arr.map(({ path, source }) => ({ path, text: source.text })),
    ),
    read: { documents: pipe(files, Arr.map(documentOf)) },
  }).pipe(
    Effect.flatMap((input) => Effect.forEach(rules, checkNative(input), { concurrency: 1 })),
    Effect.map(Arr.flatten),
  );

import type { Finding, ToolError } from "@r_masseater/vpa";
import type { ActiveRule, NativeRule } from "@r_masseater/vpa-lintframe";
import { checkNative, encodeInput } from "@r_masseater/vpa-lintframe/addon";
import { Array as Arr, Effect, pipe } from "effect";

import type { InputKind, Source } from "#/config/index.ts";
import { documentOf } from "#/native-read.ts";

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

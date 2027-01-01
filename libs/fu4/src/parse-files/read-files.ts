import type { installAll, mergeOutcomes } from "@r_masseater/vpa";
import { callAddon } from "@r_masseater/vpa-lintframe/addon";
import { Array as Arr, Effect, Option, Result, pipe } from "effect";

import type { InputKind, Source } from "#/config/index.ts";
import { native, sourceView } from "#/native/index.ts";
import type { ParsedFile } from "#/native/index.ts";
import { kindOf, sourceOf } from "#/source/index.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

/** @hime5 fu4.read-files.read-file */
export interface ReadFile {
  readonly path: string;
  readonly kind: InputKind;
  readonly source: Source;
}

/** @hime5 fu4.read-files.read-files */
interface ReadFiles {
  readonly files: readonly ReadFile[];
  readonly unreadable: readonly Finding[];
}

/** @hime5 fu4.read-files.not-utf8-rule */
const NOT_UTF8 = "utf8";

/** @hime5 fu4.read-files.first-position */
const FIRST = 1;

const notUtf8 = (path: string): Finding => ({
  rule: NOT_UTF8,
  file: path,
  line: FIRST,
  column: FIRST,
  message: "The file is not valid UTF-8, so fu4 cannot read it",
});

const readFile = ({ path, source }: ParsedFile): readonly Result.Result<ReadFile, Finding>[] =>
  pipe(
    Option.fromUndefinedOr(source),
    Option.match({
      onNone: () => [Result.fail(notUtf8(path))],
      onSome: (bytes) =>
        pipe(
          kindOf(path),
          Option.map((kind) => Result.succeed({ path, kind, source: sourceOf(sourceView(bytes)) })),
          Option.toArray,
        ),
    }),
  );

/** @stability experimental */
export const readFiles = (
  root: string,
  paths: readonly string[],
): Effect.Effect<ReadFiles, ToolError> =>
  callAddon({
    addon: native,
    name: "fu4",
    files: paths.length,
    call: (addon) => addon.parsePaths(root, paths),
  }).pipe(
    Effect.map((parsed) => {
      const read = pipe(parsed, Arr.flatMap(readFile));
      return { files: Arr.getSuccesses(read), unreadable: Arr.getFailures(read) };
    }),
  );

import { callAddon } from "@r_masseater/vpa-lintframe/addon";
import { Array as Arr, Effect, Result, pipe } from "effect";

import type { Finding, ReadFile, ToolError } from "#/config/index.ts";
import { kindOf, sourceOf } from "#/source/index.ts";

import { native } from "./native/index.ts";
import type { ParsedFile } from "./native/index.ts";

/** @hime5 fu4.read-files.read-files */
interface ReadFiles {
  readonly files: readonly ReadFile[];
  readonly unreadable: readonly Finding[];
}

/** @hime5 fu4.read-files.not-utf8-rule */
const NOT_UTF8 = "utf8";

/** @hime5 fu4.read-files.file-start */
const FILE_START = 1;

const notUtf8 = (path: string): Finding => ({
  rule: NOT_UTF8,
  file: path,
  line: FILE_START,
  column: FILE_START,
  message: "The file is not valid UTF-8, so fu4 cannot read it",
});

const readFile = ({ path, source }: ParsedFile): Result.Result<ReadFile, Finding> =>
  pipe(
    Result.fromNullishOr(source, () => notUtf8(path)),
    Result.map((bytes) => ({ path, kind: kindOf(path), source: sourceOf(bytes) })),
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
      const read = pipe(parsed, Arr.map(readFile));
      return { files: Arr.getSuccesses(read), unreadable: Arr.getFailures(read) };
    }),
  );

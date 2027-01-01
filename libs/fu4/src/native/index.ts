import type { installAll } from "@r_masseater/vpa";
import { exposes, loadAddon } from "@r_masseater/vpa-lintframe/addon";
import type { Effect } from "effect";

export { CONCRETE, FLAG, NONE, SEMANTIC, sourceView } from "./view.ts";
export type { SourceView } from "./view.ts";

type ToolError = Effect.Error<typeof installAll>;

/** @hime5 fu4.native.parsed-file */
export interface ParsedFile {
  readonly path: string;
  readonly source?: Uint8Array;
}

/** @hime5 fu4.native.native */
export interface Native {
  readonly startSpans: () => void;
  readonly takeSpans: () => string;
  readonly parsePaths: (root: string, paths: readonly string[]) => readonly ParsedFile[];
  readonly parseText: (text: string) => Uint8Array;
  readonly parseScript: (language: string, text: string) => Uint8Array;
  readonly readText: (root: string, path: string) => string | null;
  readonly pathExists: (root: string, path: string) => boolean;
}

/** @hime5 fu4.native.native-functions */
const NATIVE_FUNCTIONS = [
  "startSpans",
  "takeSpans",
  "parsePaths",
  "parseText",
  "parseScript",
  "readText",
  "pathExists",
] as const;

const isNative = exposes<Native>(NATIVE_FUNCTIONS);

/**
 * @hime5 fu4.native.addon
 * @stability experimental
 */
export const native: Effect.Effect<Native, ToolError> = loadAddon({
  packageName: "@r_masseater/fu4",
  binary: "fu4",
  from: import.meta.url,
  isAddon: isNative,
});

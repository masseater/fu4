import type { mergeOutcomes } from "@r_masseater/vpa";
import { callAddon, traceparent } from "@r_masseater/vpa-lintframe/addon";
import { Effect, Option, pipe } from "effect";

import { failedWith } from "#/errors.ts";
import type { ReadFile } from "#/native-findings.ts";
import { native, sourceView } from "#/native/index.ts";
import type { ParsedFile } from "#/native/index.ts";
import { kindOf, sourceOf } from "#/source/index.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

/** @hime5 fu4.parsed-files.not-utf8-rule */
const NOT_UTF8 = "utf8";

/** @hime5 fu4.parsed-files.first-position */
const FIRST = 1;

const notUtf8 = (path: string): Finding => ({
  rule: NOT_UTF8,
  file: path,
  line: FIRST,
  column: FIRST,
  message: "The file is not valid UTF-8, so fu4 cannot read it",
});

export const parsedFiles = Effect.fn(function* parsedFiles(
  root: string,
  targets: readonly string[],
) {
  const parent = yield* traceparent;
  return yield* callAddon({
    addon: native,
    name: "fu4",
    files: targets.length,
    call: (loaded): readonly ParsedFile[] =>
      loaded.parsePaths(root, targets, { traceparent: Option.getOrUndefined(parent) }),
    failWith: failedWith,
  });
});

export const readableOf = ({ path, source }: ParsedFile): readonly ReadFile[] =>
  pipe(
    Option.all({ kind: kindOf(path), bytes: Option.fromUndefinedOr(source) }),
    Option.map(({ kind, bytes }): ReadFile => ({
      path,
      kind,
      source: sourceOf(sourceView(bytes)),
    })),
    Option.toArray,
  );

export const parsedText = Effect.fn(function* parsedText(
  text: string,
  file: Omit<ReadFile, "source">,
) {
  const addon = yield* native;
  const read: ReadFile = { ...file, source: sourceOf(sourceView(addon.parseText(text))) };
  return read;
});

/** @stability experimental */
export const unreadableOf = ({ path, source }: ParsedFile): readonly Finding[] =>
  pipe(
    Option.fromUndefinedOr(source),
    Option.match({ onNone: () => [notUtf8(path)], onSome: () => [] }),
  );

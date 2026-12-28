import type { mergeOutcomes } from "@r_masseater/vpa";
import { Clock, Context, Effect, Exit, Option, pipe } from "effect";

import { failedWith } from "#/errors.ts";
import type { Fu4Error } from "#/errors.ts";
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

const recordFiles = Effect.fnUntraced(function* recordFiles(
  calledAt: bigint,
  files: readonly ParsedFile[],
) {
  const tracer = yield* Effect.tracer;
  const parent = yield* Effect.currentSpan;
  for (const { path, startedAt, endedAt } of files) {
    const span = tracer.span({
      name: "fu4.parse_file",
      parent: Option.some(parent),
      annotations: Context.empty(),
      links: [],
      startTime: calledAt + BigInt(startedAt),
      kind: "internal",
      root: false,
      sampled: parent.sampled,
    });
    span.attribute("code.file.path", path);
    span.end(calledAt + BigInt(endedAt), Exit.void);
  }
});

export const parsedFiles = (
  root: string,
  targets: readonly string[],
): Effect.Effect<readonly ParsedFile[], Fu4Error> =>
  Effect.gen(function* parse() {
    const addon = yield* native;
    const calledAt = yield* Clock.currentTimeNanos;
    const files = yield* Effect.try({
      try: () => addon.parsePaths(root, targets),
      catch: failedWith("fu4 could not lint"),
    });
    yield* Effect.ignore(recordFiles(calledAt, files));
    return files;
  }).pipe(Effect.withSpan("fu4.native", { attributes: { "fu4.files": targets.length } }));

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

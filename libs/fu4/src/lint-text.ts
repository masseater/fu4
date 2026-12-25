import type { installAll, defineTool, mergeOutcomes } from "@r_masseater/vpa";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { INPUT_KIND } from "#/config/index.ts";
import type { Diagnostic, Fu4Config, InputKind } from "#/config/index.ts";
import type { Fu4Error } from "#/errors.ts";
import { findingsIn } from "#/lint.ts";
import { parsedText } from "#/parsed-files.ts";
import { orderedBy } from "#/run-rules/index.ts";
import { kindOf } from "#/source/index.ts";

import { linter } from "./linter.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fu4.lint-text.input */
interface LintTextInput {
  readonly root: string;
  readonly path: string;
  readonly text: string;
  readonly kind?: InputKind;
  readonly config?: Fu4Config;
}

/** @hime5 fu4.lint-text.start */
const START = 1;

const kindFor = (input: LintTextInput): InputKind =>
  pipe(
    Option.fromNullishOr(input.kind),
    Option.orElse(() => kindOf(input.path)),
    Option.getOrElse((): InputKind => INPUT_KIND.workflow),
  );

const diagnosticOf = ({ file, line, column, ...finding }: Finding): Diagnostic => ({
  ...finding,
  path: file,
  line: line ?? START,
  column: column ?? START,
});

const ordered = orderedBy(({ path }: Diagnostic) => path);

/** @stability experimental */
export const lintText = (
  input: LintTextInput,
): Effect.Effect<readonly Diagnostic[], Fu4Error | ToolError, ToolServices> =>
  Effect.gen(function* lintOne() {
    const { root, path, config = {} } = input;
    const rules = yield* linter.resolve({ root, settings: config, file: path });
    const { settings } = yield* linter.plan({ key: "fu4", root, settings: config, files: [] });
    const file = yield* parsedText(input.text, { path, kind: kindFor(input) });
    const found = yield* findingsIn({ root, settings, files: [file], rules });
    return ordered(pipe(found, Arr.map(diagnosticOf)));
  });

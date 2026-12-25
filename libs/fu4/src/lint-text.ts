import type { installAll, defineTool } from "@r_masseater/vpa";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { INPUT_KIND } from "#/config/index.ts";
import type { Diagnostic, Fu4Config, InputKind } from "#/config/index.ts";
import type { Fu4Error } from "#/errors.ts";
import { native, sourceView } from "#/native/index.ts";
import { projectOf, scriptParser } from "#/project.ts";
import { isTypeScript } from "#/rule-kind.ts";
import { orderedBy, runFile } from "#/run-rules/index.ts";
import { kindOf, sourceOf } from "#/source/index.ts";

import { linter } from "./linter.ts";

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

const layersOf = (config: Fu4Config): readonly Fu4Config[] => [
  ...pipe(config.extends ?? [], Arr.flatMap(layersOf)),
  config,
];

/** @hime5 fu4.lint-text.no-settings */
const NO_SETTINGS: Readonly<Record<string, unknown>> = {};

const settingsOf = (config: Fu4Config): Readonly<Record<string, unknown>> =>
  pipe(
    layersOf(config),
    Arr.flatMap(({ settings }) => Option.toArray(Option.fromUndefinedOr(settings))),
    Arr.last,
    Option.getOrElse(() => NO_SETTINGS),
  );

const kindFor = (input: LintTextInput): InputKind =>
  pipe(
    Option.fromNullishOr(input.kind),
    Option.orElse(() => kindOf(input.path)),
    Option.getOrElse((): InputKind => INPUT_KIND.workflow),
  );

const ordered = orderedBy(({ path }: Diagnostic) => path);

/** @stability experimental */
export const lintText = (
  input: LintTextInput,
): Effect.Effect<readonly Diagnostic[], Fu4Error | ToolError, ToolServices> =>
  Effect.gen(function* lintOne() {
    const config = input.config ?? {};
    const active = yield* linter.resolve({ root: input.root, settings: config, file: input.path });
    const addon = yield* native;
    const rules = pipe(active, Arr.filter(isTypeScript));
    const parsed = sourceOf(sourceView(addon.parseText(input.text)));
    const results = yield* runFile({
      path: input.path,
      kind: kindFor(input),
      source: parsed,
      rules,
      settings: settingsOf(config),
      project: projectOf(input.root, addon),
      parseScript: scriptParser(addon),
    });
    return ordered(results);
  });

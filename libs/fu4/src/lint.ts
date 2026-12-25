import { toolFailed } from "@r_masseater/vpa";
import type { mergeOutcomes, installAll, defineTool } from "@r_masseater/vpa";
import type { defineLinter } from "@r_masseater/vpa-lintframe";
import { Array as Arr, Effect, pipe } from "effect";

import type { Rule } from "#/config/index.ts";
import type { Fu4Error } from "#/errors.ts";
import { nativeFindings } from "#/native-findings.ts";
import type { ReadFile } from "#/native-findings.ts";
import type { OwnSchema } from "#/own-settings.ts";
import { parsedFiles, readableOf, unreadableOf } from "#/parsed-files.ts";
import { isNative, isTypeScript } from "#/rule-kind.ts";
import { typeScriptFindings } from "#/typescript-findings.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

type LintCall = Parameters<
  Parameters<typeof defineLinter<Rule, typeof OwnSchema.fields>>[0]["lint"]
>[0];

type LintGroup = LintCall["groups"][number];

/**
 * @hime5 fu4.lint.read-files
 * @stability experimental
 */
export interface ReadFiles extends Pick<LintCall, "root" | "settings"> {
  readonly files: readonly ReadFile[];
  readonly rules: LintGroup["rules"];
}

/** @stability experimental */
export const findingsIn = ({
  root,
  settings,
  files,
  rules,
}: ReadFiles): Effect.Effect<readonly Finding[], Fu4Error | ToolError> =>
  Effect.gen(function* byLanguage() {
    const typeScript = yield* typeScriptFindings({
      root,
      settings: settings.settings ?? {},
      files,
      rules: pipe(rules, Arr.filter(isTypeScript)),
    });
    const natives = yield* nativeFindings(root, files, pipe(rules, Arr.filter(isNative)));
    return [...typeScript, ...natives];
  });

const lintGroup =
  ({ root, settings }: LintCall) =>
  ({ files, rules }: LintGroup): Effect.Effect<readonly Finding[], ToolError> =>
    Effect.gen(function* lintFiles() {
      const parsed = yield* parsedFiles(root, files);
      const readable = pipe(parsed, Arr.flatMap(readableOf));
      const found = yield* findingsIn({ root, settings, files: readable, rules });
      return [...pipe(parsed, Arr.flatMap(unreadableOf)), ...found];
    }).pipe(Effect.mapError(toolFailed("fu4")));

/** @stability experimental */
export const lint = (call: LintCall): Effect.Effect<readonly Finding[], ToolError, ToolServices> =>
  Effect.forEach(call.groups, lintGroup(call), { concurrency: 1 }).pipe(Effect.map(Arr.flatten));

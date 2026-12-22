import { toolFailed } from "@r_masseater/vpa";
import type { mergeOutcomes, installAll, defineTool } from "@r_masseater/vpa";
import type { defineLinter } from "@r_masseater/vpa-lintframe";
import { Array as Arr, Effect, pipe } from "effect";

import type { Rule } from "#/config/index.ts";
import { nativeFindings } from "#/native-findings.ts";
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

const lintGroup =
  (call: LintCall) =>
  (group: LintGroup): Effect.Effect<readonly Finding[], ToolError> =>
    Effect.gen(function* lintFiles() {
      const parsed = yield* parsedFiles(call.root, group.files);
      const files = pipe(parsed, Arr.flatMap(readableOf));
      const typeScript = yield* typeScriptFindings({
        root: call.root,
        settings: call.settings.settings ?? {},
        files,
        rules: pipe(group.rules, Arr.filter(isTypeScript)),
      });
      const natives = yield* nativeFindings(
        call.root,
        files,
        pipe(group.rules, Arr.filter(isNative)),
      );
      return [...pipe(parsed, Arr.flatMap(unreadableOf)), ...typeScript, ...natives];
    }).pipe(Effect.mapError(toolFailed("fu4")));

/** @stability experimental */
export const lint = (call: LintCall): Effect.Effect<readonly Finding[], ToolError, ToolServices> =>
  Effect.forEach(call.groups, lintGroup(call), { concurrency: 1 }).pipe(Effect.map(Arr.flatten));

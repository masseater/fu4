import { toolFailed } from "@r_masseater/vpa";
import type { Finding, ToolError, ToolServices } from "@r_masseater/vpa";
import type { Lint, LintCall, LintGroup, NativeRule } from "@r_masseater/vpa-lintframe";
import { Array as Arr, Effect, pipe } from "effect";

import type { OwnSettings, Rule } from "#/config/index.ts";
import { nativeFindings } from "#/native-findings.ts";
import { parsedFiles, readableOf, unreadableOf } from "#/parsed-files.ts";
import { isNative, isTypeScript } from "#/rule-kind.ts";
import { typeScriptFindings } from "#/typescript-findings.ts";

/** @hime5 fu4.lint.group-call */
type FuLintCall = LintCall<Rule | NativeRule, OwnSettings>;

const lintGroup =
  (call: FuLintCall) =>
  (group: LintGroup<Rule | NativeRule>): Effect.Effect<readonly Finding[], ToolError> =>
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
export const lint: Lint<Rule, OwnSettings> = (
  call,
): Effect.Effect<readonly Finding[], ToolError, ToolServices> =>
  Effect.forEach(call.groups, lintGroup(call), { concurrency: 1 }).pipe(Effect.map(Arr.flatten));

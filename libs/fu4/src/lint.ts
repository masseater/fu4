import type { defineTool } from "@r_masseater/vpa";
import type { defineLinter } from "@r_masseater/vpa-lintframe";
import { Array as Arr, Effect, pipe } from "effect";

import { isNative, isTypeScript } from "#/config/index.ts";
import type { Finding, OwnSchema, Rule, ToolError } from "#/config/index.ts";
import { nativeFindings } from "#/native-rules/index.ts";
import { readFiles } from "#/parse-files/index.ts";
import { refuseNeeding, refuseWithoutKinds } from "#/refusals.ts";
import { typeScriptFindings } from "#/run-rules/index.ts";

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

type Lint = Parameters<typeof defineLinter<Rule, typeof OwnSchema.fields>>[0]["lint"];

type LintCall = Parameters<Lint>[0];

type LintGroup = LintCall["groups"][number];

const settingsOf = ({ settings: { settings = {} } }: LintCall): Readonly<Record<string, unknown>> =>
  settings;

const lintGroup = (
  call: LintCall,
): ((group: LintGroup) => Effect.Effect<readonly Finding[], ToolError>) =>
  Effect.fn(function* lintFiles(group: LintGroup): Effect.fn.Return<readonly Finding[], ToolError> {
    const { root } = call;
    const { files, unreadable } = yield* readFiles(root, group.files);
    const typeScript = yield* typeScriptFindings({
      root,
      settings: settingsOf(call),
      files,
      rules: pipe(group.rules, Arr.filter(isTypeScript)),
    });
    const natives = yield* nativeFindings(root, files, pipe(group.rules, Arr.filter(isNative)));
    return [...unreadable, ...typeScript, ...natives];
  });

const activeIn = ({ groups }: LintCall): readonly LintGroup["rules"][number][] =>
  pipe(
    groups,
    Arr.flatMap(({ rules }) => rules),
    Arr.dedupeWith((left, right) => left.id === right.id),
  );

/** @stability experimental */
export const lint: (
  call: LintCall,
) => Effect.Effect<Effect.Success<ReturnType<Lint>>, ToolError, ToolServices> = Effect.fn(
  function* lint(
    call: LintCall,
  ): Effect.fn.Return<Effect.Success<ReturnType<Lint>>, ToolError, ToolServices> {
    const active = pipe(activeIn(call), Arr.filter(isTypeScript));
    yield* refuseWithoutKinds(active);
    yield* refuseNeeding(active, settingsOf(call));
    const found = yield* Effect.forEach(call.groups, lintGroup(call), { concurrency: 1 });
    return { findings: Arr.flatten(found) };
  },
);

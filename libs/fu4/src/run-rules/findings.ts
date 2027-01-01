import type { installAll, mergeOutcomes } from "@r_masseater/vpa";
import { Array as Arr, Effect, pipe } from "effect";

import type { ActiveRule, Diagnostic, Rule, RuleContext } from "#/config/index.ts";
import { parsersFor } from "#/parse-files/index.ts";
import type { ReadFile } from "#/parse-files/index.ts";

import { runFile } from "./run.ts";

type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

type ToolError = Effect.Error<typeof installAll>;

/**
 * @hime5 fu4.run-findings.input
 * @stability experimental
 */
export interface TypeScriptInput extends Pick<RuleContext, "settings"> {
  readonly root: string;
  readonly files: readonly ReadFile[];
  readonly rules: readonly ActiveRule<Rule>[];
}

/** @hime5 fu4.run-findings.concurrent */
const CONCURRENT = { concurrency: "unbounded" } as const;

const findingOf = ({ path, ...diagnostic }: Diagnostic): Finding => ({
  ...diagnostic,
  file: path,
});

/** @stability experimental */
export const typeScriptFindings = ({
  root,
  settings,
  files,
  rules,
}: TypeScriptInput): Effect.Effect<readonly Finding[], ToolError> =>
  Effect.gen(function* typeScript() {
    const parsers = yield* parsersFor(root);
    const results = yield* Effect.forEach(
      files,
      (file) => runFile({ ...file, ...parsers(), rules, settings }),
      CONCURRENT,
    );
    return pipe(Arr.flatten(results), Arr.map(findingOf));
  });

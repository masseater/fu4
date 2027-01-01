import { Array as Arr, Effect } from "effect";

import type {
  ActiveRule,
  Finding,
  ReadFile,
  Rule,
  RuleContext,
  ToolError,
} from "#/config/index.ts";
import { parsersFor } from "#/parse-files/index.ts";

import { runFile } from "./run.ts";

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

/** @stability experimental */
export const typeScriptFindings: (
  input: TypeScriptInput,
) => Effect.Effect<readonly Finding[], ToolError> = Effect.fn(function* typeScriptFindings({
  root,
  settings,
  files,
  rules,
}: TypeScriptInput): Effect.fn.Return<readonly Finding[], ToolError> {
  const parsers = yield* parsersFor(root);
  const results = yield* Effect.forEach(
    files,
    (file) => runFile({ ...file, ...parsers(), rules, settings }),
    CONCURRENT,
  );
  return Arr.flatten(results);
});

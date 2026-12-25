import { Array as Arr, Option, Record as Rec, Result, String as Str, pipe } from "effect";

import type { RuleContext } from "#/fu4.ts";
import type { GitHubEffect } from "#/github/index.ts";
import { declarations, pinnedOf } from "#/pinned/index.ts";
import type { Lookup } from "#/pinned/index.ts";
import { CALL_INPUT_KIND } from "#/workflow/reusable-model.ts";
import type { CallInput, ReusableMetadata } from "#/workflow/reusable-model.ts";

import { reusableOf } from "./reusable.ts";

const withoutType = (input: CallInput): CallInput => ({ ...input, kind: CALL_INPUT_KIND.any });

const withoutTypes = (metadata: ReusableMetadata): ReusableMetadata => ({
  ...metadata,
  inputs: pipe(metadata.inputs, Rec.map(withoutType)),
});

const workflowsAt = declarations({
  kind: "workflow",
  filesIn: (path) => [path],
  read: (source) => Result.map(reusableOf(source), withoutTypes),
});

const namesFile = (spec: string): boolean =>
  Option.exists(pinnedOf(spec), ({ path }) => Str.isNonEmpty(path));

export const pinnedWorkflows =
  (parseYaml: RuleContext["parseYaml"]) =>
  (specs: readonly string[]): GitHubEffect<Lookup<ReusableMetadata>> =>
    pipe(specs, Arr.filter(namesFile), workflowsAt(parseYaml));

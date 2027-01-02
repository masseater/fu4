import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import type { Lookup } from "@r_masseater/fu4-github-client/lookups";
import { declarations, pinnedOf } from "@r_masseater/fu4-github-client/pinned";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, Record as Rec, Result, String as Str, pipe } from "effect";

import { CALL_INPUT_KIND } from "./reusable-model.ts";
import type { CallInput, ReusableMetadata } from "./reusable-model.ts";
import { reusableOf } from "./reusable.ts";

const withoutType = (input: CallInput): CallInput => ({ ...input, kind: CALL_INPUT_KIND.any });

const withoutTypes = (metadata: ReusableMetadata): ReusableMetadata => ({
  ...metadata,
  inputs: pipe(metadata.inputs, Rec.map(withoutType)),
});

const workflowsAt = declarations({
  kind: INPUT_KIND.workflow,
  filesIn: (path) => [path],
  read: (source) => Result.map(reusableOf(source), withoutTypes),
});

const namesFile = (spec: string): boolean =>
  Option.exists(pinnedOf(spec), ({ path }) => Str.isNonEmpty(path));

export const pinnedWorkflows =
  (parseYaml: RuleContext["parseYaml"]) =>
  (specs: readonly string[]): GitHubEffect<Lookup<ReusableMetadata>> =>
    pipe(specs, Arr.filter(namesFile), workflowsAt(parseYaml));

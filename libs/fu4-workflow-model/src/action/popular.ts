import data from "@r_masseater/fu4-github-data/github/popular-actions.json" with { type: "json" };
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { EMPTY_ACTION, EMPTY_RUNS } from "./types.ts";
import type { ActionInput, ActionMetadata } from "./types.ts";

/** @hime5 fu4-workflow-model.action.popular-action */
interface PopularAction {
  readonly name: string;
  readonly inputs: Readonly<Record<string, ActionInput>>;
  readonly outputs: Readonly<Record<string, unknown>>;
  readonly skipInputs: boolean;
  readonly skipOutputs: boolean;
  readonly using: string;
}

/** @hime5 fu4-workflow-model.action.actions */
const ACTIONS: Readonly<Record<string, PopularAction>> = data.actions;

/** @hime5 fu4-workflow-model.action.outdated */
const OUTDATED = new Set<string>(data.outdated);

const metadataOf = (action: PopularAction): ActionMetadata => ({
  ...EMPTY_ACTION,
  name: action.name,
  inputs: Rec.fromEntries(
    pipe(
      Rec.values(action.inputs),
      Arr.map((input) => [Str.toLowerCase(input.name), input] as const),
    ),
  ),
  outputs: Rec.fromEntries(
    pipe(
      Rec.keys(action.outputs),
      Arr.map((name) => [Str.toLowerCase(name), name] as const),
    ),
  ),
  skipInputs: action.skipInputs,
  skipOutputs: action.skipOutputs,
  runs: { ...EMPTY_RUNS, using: action.using },
});

/** @hime5 fu4-workflow-model.action.names-outputs */
const NAMES_OUTPUTS: ReadonlySet<string> = new Set([
  "hashicorp/vault-action",
  "step-security/changed-files",
  "tj-actions/changed-files",
]);

const calledIn = (spec: string): string => Arr.headNonEmpty(Str.split("@")(spec));

export const namedFreely = (spec: string): Pick<ActionMetadata, "skipInputs" | "skipOutputs"> => {
  const called = calledIn(spec);
  const versions = pipe(
    Rec.toEntries(ACTIONS),
    Arr.filter(([each]) => calledIn(each) === called),
    Arr.map(([, action]) => action),
  );
  return {
    skipInputs: pipe(
      versions,
      Arr.some((action) => action.skipInputs),
    ),
    skipOutputs:
      NAMES_OUTPUTS.has(called) ||
      pipe(
        versions,
        Arr.some((action) => action.skipOutputs),
      ),
  };
};

export const isOutdated = (spec: string): boolean => OUTDATED.has(spec);

export const popular = (spec: string): Option.Option<ActionMetadata> =>
  Option.map(Rec.get(ACTIONS, spec), metadataOf);

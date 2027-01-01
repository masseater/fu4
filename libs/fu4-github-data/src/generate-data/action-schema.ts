import { Array as Arr, Effect, Schema, pipe } from "effect";
import type { HttpClient } from "effect/http";

import type { GenerateDataError } from "./errors.ts";
import { fetchDecoded } from "./fetch.ts";
import { isRetiredRuntime } from "./runtime.ts";
import { ACTION_SCHEMA } from "./sources.ts";

/** @hime5 fu4-github-data.generate-data.enumerated */
const Enumerated = Schema.Struct({ enum: Schema.Array(Schema.String) });

/** @hime5 fu4-github-data.generate-data.branding */
const Branding = Schema.Struct({
  properties: Schema.Struct({ color: Enumerated, icon: Enumerated }),
});

/** @hime5 fu4-github-data.generate-data.java-script-runs */
const JavaScriptRuns = Schema.Struct({ properties: Schema.Struct({ using: Enumerated }) });

/** @hime5 fu4-github-data.generate-data.action-schema */
const ActionSchema = Schema.Struct({
  properties: Schema.Struct({ branding: Branding }),
  definitions: Schema.Struct({ "runs-javascript": JavaScriptRuns }),
});

/** @hime5 fu4-github-data.generate-data.action-vocabulary-type */
export interface ActionVocabulary {
  readonly colors: readonly string[];
  readonly icons: readonly string[];
  readonly runtimes: readonly string[];
}

/**
 * @hime5 fu4-github-data.generate-data.action-vocabulary
 * @internal
 */
export const actionVocabulary: Effect.Effect<
  ActionVocabulary,
  GenerateDataError,
  HttpClient.HttpClient
> = Effect.gen(function* actionVocabulary() {
  const schema = yield* fetchDecoded(ActionSchema, "the action schema", ACTION_SCHEMA);
  const { color, icon } = schema.properties.branding.properties;
  const { using } = schema.definitions["runs-javascript"].properties;
  return {
    colors: color.enum,
    icons: icon.enum,
    runtimes: pipe(
      using.enum,
      Arr.filter((runtime) => !isRetiredRuntime(runtime)),
    ),
  };
});

import {
  Array as Arr,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { HttpClient } from "effect/http";
import { parse as parseYaml } from "yaml";

import type { ActionInput, PopularAction } from "#/action-metadata/index.ts";

import { failedWith } from "./errors.ts";
import type { GenerateDataError } from "./errors.ts";
import { fetchDecoded, fetchIfFound } from "./fetch.ts";
import { isRetiredRuntime } from "./runtime.ts";

/** @hime5 fu4-github-data.generate-data.popular-seed */
const POPULAR_SEED =
  "https://raw.githubusercontent.com/rhysd/actionlint/v1.7.12/scripts/generate-popular-actions/popular_actions.json";

const rawFile = (path: string): string => `https://raw.githubusercontent.com/${path}`;

/** @hime5 fu4-github-data.generate-data.fetch-concurrency */
const FETCH_CONCURRENCY = 8;

/** @hime5 fu4-github-data.generate-data.missing-text */
const MISSING_TEXT = Effect.succeed("");

/** @hime5 fu4-github-data.generate-data.not-skipped */
const NOT_SKIPPED = Effect.succeed(false);

/** @hime5 fu4-github-data.generate-data.yml-extension */
const YML = Effect.succeed("yml");

/** @hime5 fu4-github-data.generate-data.no-fields */
const NO_FIELDS = Effect.succeed({});

/** @hime5 fu4-github-data.generate-data.text */
const Text = Schema.String.pipe(Schema.withDecodingDefaultKey(MISSING_TEXT));

/** @hime5 fu4-github-data.generate-data.skip */
const Skip = Schema.Boolean.pipe(Schema.withDecodingDefaultKey(NOT_SKIPPED));

/** @hime5 fu4-github-data.generate-data.registry-entry */
const RegistryEntry = Schema.Struct({
  slug: Schema.String,
  path: Text,
  tags: Schema.Array(Schema.String),
  file_ext: Schema.String.pipe(Schema.withDecodingDefaultKey(YML)),
  skip_inputs: Skip,
  skip_outputs: Skip,
});

/** @hime5 fu4-github-data.generate-data.registry */
const Registry = Schema.Array(RegistryEntry);

type Entry = typeof RegistryEntry.Type;

/** @hime5 fu4-github-data.generate-data.fields */
const Fields = Schema.Record(Schema.String, Schema.Unknown);

/** @hime5 fu4-github-data.generate-data.input */
const Input = Schema.NullOr(Fields);

/** @hime5 fu4-github-data.generate-data.inputs */
const Inputs = Schema.NullOr(Schema.Record(Schema.String, Input)).pipe(
  Schema.withDecodingDefaultKey(NO_FIELDS),
);

/** @hime5 fu4-github-data.generate-data.outputs */
const Outputs = Schema.NullOr(Fields).pipe(Schema.withDecodingDefaultKey(NO_FIELDS));

/** @hime5 fu4-github-data.generate-data.action-yaml */
const ActionYaml = Schema.Struct({
  name: Text,
  inputs: Inputs,
  outputs: Outputs,
  runs: Schema.Struct({ using: Text }),
});

const decodeAction = Schema.decodeUnknownEffect(ActionYaml);

/** @hime5 fu4-github-data.generate-data.popular-actions-type */
export interface PopularActions {
  readonly actions: Readonly<Record<string, PopularAction>>;
  readonly outdated: readonly string[];
}

/** @hime5 fu4-github-data.generate-data.fetched */
interface Fetched {
  readonly spec: string;
  readonly action: PopularAction;
}

const inputOf = (name: string, input: typeof Input.Type): readonly [string, ActionInput] => {
  const fields = input ?? {};
  const message = pipe(
    Rec.get(fields, "deprecationMessage"),
    Option.filter(Predicate.isString),
    Option.map(Str.trim),
    Option.getOrElse(() => ""),
  );
  return [
    Str.toLowerCase(name),
    {
      name,
      required:
        Rec.get(fields, "required").pipe(Option.exists((required) => required === true)) &&
        !Rec.has(fields, "default"),
      deprecated: Rec.has(fields, "deprecationMessage"),
      deprecationMessage: message,
    },
  ];
};

const toAction =
  (entry: Entry) =>
  (metadata: typeof ActionYaml.Type): PopularAction => ({
    name: metadata.name,
    inputs: pipe(
      Rec.toEntries(metadata.inputs ?? {}),
      Arr.map(([name, input]) => inputOf(name, input)),
      Rec.fromEntries,
    ),
    outputs: pipe(
      Rec.keys(metadata.outputs ?? {}),
      Arr.map((name) => [Str.toLowerCase(name), { name }] as const),
      Rec.fromEntries,
    ),
    skipInputs: entry.skip_inputs,
    skipOutputs: entry.skip_outputs,
    using: metadata.runs.using,
  });

const fetchAction =
  (entry: Entry) =>
  (
    tag: string,
  ): Effect.Effect<Option.Option<Fetched>, GenerateDataError, HttpClient.HttpClient> => {
    const file = `${entry.path}/action.${entry.file_ext}`;
    const read = (source: string): Effect.Effect<Fetched, GenerateDataError> =>
      Effect.mapBoth(decodeAction(parseYaml(source, { uniqueKeys: false })), {
        onFailure: failedWith(`could not read the metadata of ${entry.slug}@${tag}`),
        onSuccess: (metadata) => ({
          spec: `${entry.slug}${entry.path}@${tag}`,
          action: toAction(entry)(metadata),
        }),
      });
    return fetchIfFound(rawFile(`${entry.slug}/${tag}${file}`)).pipe(
      Effect.flatMap((source) => pipe(source, Option.map(read), Effect.transposeOption)),
    );
  };

const isOutdated = ({ action }: Fetched): boolean =>
  Str.isEmpty(action.using) || isRetiredRuntime(action.using);

/**
 * @hime5 fu4-github-data.generate-data.popular-actions
 * @internal
 */
export const popularActions: Effect.Effect<
  PopularActions,
  GenerateDataError,
  HttpClient.HttpClient
> = Effect.gen(function* popularActions() {
  const registry = yield* fetchDecoded(Registry, "the popular action list", POPULAR_SEED);
  const requests = pipe(
    registry,
    Arr.flatMap((entry) => pipe(entry.tags, Arr.map(fetchAction(entry)))),
  );
  const fetched = yield* Effect.all(requests, { concurrency: FETCH_CONCURRENCY });
  const sorted = pipe(
    fetched,
    Arr.getSomes,
    Arr.sortWith(({ spec }) => spec, Str.Order),
  );
  return {
    actions: pipe(
      sorted,
      Arr.filter((found) => !isOutdated(found)),
      Arr.map(({ spec, action }) => [spec, action] as const),
      Rec.fromEntries,
    ),
    outdated: pipe(
      sorted,
      Arr.filter(isOutdated),
      Arr.map(({ spec }) => spec),
    ),
  };
});

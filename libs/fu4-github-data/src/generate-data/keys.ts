import { Array as Arr, Effect, Option, Record as Rec, Schema, String as Str, pipe } from "effect";
import type { HttpClient } from "effect/http";

import { failedWith } from "./errors.ts";
import type { GenerateDataError } from "./errors.ts";
import { fetchText } from "./fetch.ts";
import { ACTION_PARSER_SCHEMA, WORKFLOW_PARSER_SCHEMA, WORKFLOW_SCHEMA } from "./sources.ts";

/** @hime5 fu4-github-data.generate-data.with-properties */
const WithProperties = Schema.Struct({
  properties: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
});

/** @hime5 fu4-github-data.generate-data.parser-definition */
const ParserDefinition = Schema.Struct({ mapping: Schema.optionalKey(WithProperties) });

/** @hime5 fu4-github-data.generate-data.keys-parser-schema */
const ParserSchema = Schema.Struct({
  definitions: Schema.Record(Schema.String, ParserDefinition),
});

/** @hime5 fu4-github-data.generate-data.published-schema */
const PublishedSchema = Schema.Struct({
  ...WithProperties.fields,
  definitions: Schema.Record(Schema.String, WithProperties),
});

/** @hime5 fu4-github-data.generate-data.workflow-sections */
const WORKFLOW_SECTIONS: Readonly<Record<string, readonly string[]>> = {
  workflow: ["workflow-root-strict"],
  job: ["job-factory", "workflow-job"],
  runStep: ["run-step"],
  actionStep: ["regular-step"],
  waitStep: ["wait-step"],
  waitAllStep: ["wait-all-step"],
  cancelStep: ["cancel-step"],
  parallelStep: ["parallel-step"],
  container: ["container-mapping"],
  services: ["service-container-mapping"],
  credentials: ["container-registry-credentials"],
  concurrency: ["concurrency-mapping"],
  environment: ["job-environment-mapping"],
  defaults: ["job-defaults"],
  defaultsRun: ["job-defaults-run"],
  runsOn: ["runs-on-mapping"],
  snapshot: ["snapshot-mapping"],
  strategy: ["strategy"],
  schedule: ["cron-mapping"],
  dispatch: ["workflow-dispatch-mapping"],
  dispatchInput: ["workflow-dispatch-input"],
  webhook: ["push-mapping", "pull-request-mapping", "workflow-run-mapping"],
  repositoryDispatch: ["repository-dispatch-mapping"],
  imageVersion: ["image-version-mapping"],
  call: ["workflow-call-mapping"],
  callInput: ["workflow-call-input-definition"],
  callSecret: ["workflow-call-secret-mapping-definition"],
  callOutput: ["workflow-call-output-definition"],
};

/** @hime5 fu4-github-data.generate-data.action-sections */
const ACTION_SECTIONS: Readonly<Record<string, readonly string[]>> = {
  compositeRunStep: ["run-step"],
  compositeActionStep: ["uses-step"],
};

/** @hime5 fu4-github-data.generate-data.published-jobs */
const PUBLISHED_JOBS = ["normalJob", "reusableWorkflowCallJob"];

const keysIn = ({ properties }: typeof WithProperties.Type): readonly string[] =>
  pipe(Option.fromNullishOr(properties), Option.map(Rec.keys), Option.getOrElse(Arr.empty<string>));

const sorted = (keys: readonly string[]): readonly string[] =>
  pipe(keys, Arr.dedupe, Arr.sortBy(Str.Order));

const decodeParserSchema = Schema.decodeEffect(Schema.fromJsonString(ParserSchema));

const decodePublishedSchema = Schema.decodeEffect(Schema.fromJsonString(PublishedSchema));

const parserKeys = Effect.fnUntraced(function* parserKeys(
  url: string,
  sections: Readonly<Record<string, readonly string[]>>,
) {
  const source = yield* fetchText(url);
  const { definitions } = yield* decodeParserSchema(source).pipe(
    Effect.mapError(failedWith(`could not read the parser schema at ${url}`)),
  );
  const keysOf = (name: string): readonly string[] =>
    pipe(
      Rec.get(definitions, name),
      Option.flatMap(({ mapping }) => Option.fromNullishOr(mapping)),
      Option.map(keysIn),
      Option.getOrElse(Arr.empty<string>),
    );
  return pipe(
    sections,
    Rec.map((names) => sorted(pipe(names, Arr.flatMap(keysOf)))),
  );
});

/** @hime5 fu4-github-data.generate-data.published-keys */
const publishedKeys = Effect.gen(function* publishedKeys() {
  const source = yield* fetchText(WORKFLOW_SCHEMA);
  const schema = yield* decodePublishedSchema(source).pipe(
    Effect.mapError(failedWith("could not read the workflow schema")),
  );
  return {
    workflow: keysIn(schema),
    job: pipe(
      PUBLISHED_JOBS,
      Arr.flatMap((name) => Option.toArray(Rec.get(schema.definitions, name))),
      Arr.flatMap(keysIn),
    ),
  };
});

/**
 * @hime5 fu4-github-data.generate-data.keys
 * @internal
 */
export const keys: Effect.Effect<
  Record<string, readonly string[]>,
  GenerateDataError,
  HttpClient.HttpClient
> = Effect.gen(function* keys() {
  const workflow = yield* parserKeys(WORKFLOW_PARSER_SCHEMA, WORKFLOW_SECTIONS);
  const action = yield* parserKeys(ACTION_PARSER_SCHEMA, ACTION_SECTIONS);
  const published = yield* publishedKeys;
  return pipe(
    { ...workflow, ...action },
    Rec.union(published, (one, other) => sorted([...one, ...other])),
  );
});

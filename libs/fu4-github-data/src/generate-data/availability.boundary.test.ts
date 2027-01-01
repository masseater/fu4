import { Array as Arr, Effect, ManagedRuntime, Option, Record as Rec, pipe } from "effect";
import { FetchHttpClient } from "effect/http";
import { afterAll, expect, test } from "vite-plus/test";

import type { Availability } from "#/availability/index.ts";
import committedAction from "#/github/action-availability.json" with { type: "json" };
import committed from "#/github/availability.json" with { type: "json" };

import { actionAvailability, availability } from "./availability.ts";
import { ACTION_PARSER_SCHEMA, CONTEXTS, WORKFLOW_PARSER_SCHEMA } from "./sources.ts";

/** @hime5 fu4-github-data.test.availability.services */
const services = ManagedRuntime.make(FetchHttpClient.layer);

afterAll(() => services.dispose());

/** @hime5 fu4-github-data.test.availability.undocumented */
const UNDOCUMENTED: readonly string[] = [
  "jobs.<job_id>.cancel-timeout-minutes",
  "jobs.<job_id>.environment.name",
  "jobs.<job_id>.services.<service_id>",
  "jobs.<job_id>.snapshot.if",
];

/** @hime5 fu4-github-data.test.availability.job-contexts */
const JOB_CONTEXTS = ["github", "inputs", "vars", "needs", "strategy", "matrix"];

/** @hime5 fu4-github-data.test.availability.parser-schema */
const PARSER_SCHEMA = {
  definitions: {
    "workflow-root": { mapping: { properties: { jobs: { type: "jobs", required: true } } } },
    jobs: { mapping: { "loose-key-type": "job-id", "loose-value-type": "job" } },
    job: { "one-of": ["job-factory", "workflow-job"] },
    "job-factory": {
      mapping: {
        properties: {
          "cancel-timeout-minutes": "number-strategy-context",
          environment: "job-environment",
          services: "services",
          snapshot: "snapshot",
        },
      },
    },
    "number-strategy-context": { context: JOB_CONTEXTS, number: {} },
    "job-environment": { context: JOB_CONTEXTS, "one-of": ["string", "job-environment-mapping"] },
    "job-environment-mapping": {
      mapping: { properties: { name: { type: "job-environment-name", required: true } } },
    },
    "job-environment-name": { context: JOB_CONTEXTS, string: {} },
    services: {
      context: JOB_CONTEXTS,
      mapping: { "loose-key-type": "non-empty-string", "loose-value-type": "services-container" },
    },
    "services-container": { context: JOB_CONTEXTS, "one-of": ["non-empty-string"] },
    snapshot: { "one-of": ["non-empty-string", "snapshot-mapping"] },
    "snapshot-mapping": { mapping: { properties: { if: "snapshot-if" } } },
    "snapshot-if": { context: JOB_CONTEXTS, string: {} },
  },
};

/** @hime5 fu4-github-data.test.availability.running-contexts */
const RUNNING_CONTEXTS = ["github", "strategy", "matrix", "job", "runner"];

/** @hime5 fu4-github-data.test.availability.step-contexts */
const STEP_CONTEXTS = [...RUNNING_CONTEXTS, "inputs", "steps", "env"];

/** @hime5 fu4-github-data.test.availability.hash-files */
const HASH_FILES = "hashFiles(1,255)";

/** @hime5 fu4-github-data.test.availability.status-functions */
const STATUS_FUNCTIONS = ["always(0,0)", "failure(0,0)", "cancelled(0,0)", "success(0,0)"];

/** @hime5 fu4-github-data.test.availability.action-schema */
const ACTION_SCHEMA = {
  definitions: {
    "action-root": {
      mapping: {
        properties: { name: "string", inputs: "inputs", outputs: "outputs", runs: "runs" },
        "loose-value-type": "any",
      },
    },
    inputs: { mapping: { "loose-value-type": "input" } },
    input: { mapping: { properties: { default: "input-default-context" } } },
    "input-default-context": { context: [...RUNNING_CONTEXTS, HASH_FILES], string: {} },
    outputs: { mapping: { "loose-value-type": "output-definition" } },
    "output-definition": { mapping: { properties: { value: { type: "output-value" } } } },
    "output-value": { context: STEP_CONTEXTS, string: {} },
    runs: { "one-of": ["container-runs", "composite-runs"] },
    "container-runs": {
      mapping: { properties: { args: "container-runs-args", env: "container-runs-env" } },
    },
    "container-runs-args": { sequence: { "item-type": "container-runs-context" } },
    "container-runs-context": { context: ["inputs"], string: {} },
    "container-runs-env": { context: ["inputs"], mapping: { "loose-value-type": "string" } },
    "composite-runs": { mapping: { properties: { steps: "composite-steps" } } },
    "composite-steps": { sequence: { "item-type": "composite-step" } },
    "composite-step": { "one-of": ["run-step", "uses-step"] },
    "run-step": {
      mapping: {
        properties: {
          name: { type: "step-text" },
          if: { type: "step-if" },
          run: { type: "step-text", required: true },
          shell: { type: "step-text", required: true },
          env: "step-env",
          "continue-on-error": { type: "step-boolean" },
          "working-directory": { type: "step-text" },
        },
      },
    },
    "uses-step": { mapping: { properties: { name: { type: "step-text" }, with: "step-with" } } },
    "step-text": { context: [...STEP_CONTEXTS, HASH_FILES], string: {} },
    "step-boolean": { context: [...STEP_CONTEXTS, HASH_FILES], boolean: {} },
    "step-env": { context: [...STEP_CONTEXTS, HASH_FILES], mapping: {} },
    "step-with": { context: [...STEP_CONTEXTS, HASH_FILES], mapping: {} },
    "step-if": { context: [...STEP_CONTEXTS, ...STATUS_FUNCTIONS, HASH_FILES], string: {} },
  },
};

const rowOf = ([key, { contexts, functions }]: readonly [string, Availability]): string =>
  `| \`${key}\` | \`${Arr.join(contexts, ", ")}\` | ${Arr.join(functions, ", ")} |`;

/** @hime5 fu4-github-data.test.availability.documentation */
const DOCUMENTATION = pipe(
  Rec.toEntries<string, Availability>(committed),
  Arr.filter(([key]) => !Arr.contains(UNDOCUMENTED, key)),
  Arr.map(rowOf),
  Arr.prependAll([
    "### Context availability",
    "",
    "| Workflow key | Context | Special functions |",
    "| ---- | ------- | ----------------- |",
  ]),
  Arr.join("\n"),
);

/** @hime5 fu4-github-data.test.availability.responses */
const RESPONSES: Readonly<Record<string, () => Response>> = {
  [CONTEXTS]: () => new Response(DOCUMENTATION),
  [WORKFLOW_PARSER_SCHEMA]: () => Response.json(PARSER_SCHEMA),
  [ACTION_PARSER_SCHEMA]: () => Response.json(ACTION_SCHEMA),
};

const fakeFetch: typeof globalThis.fetch = (input) =>
  pipe(
    Rec.get(RESPONSES, new Request(input).url),
    Option.match({
      onNone: () => Response.error(),
      onSome: (respond) => respond(),
    }),
    (response) => Promise.resolve(response),
  );

test("writes every key under the name that the rules look it up by", () =>
  Effect.gen(function* regenerated() {
    const table = yield* availability;

    expect(table).toStrictEqual(committed);
  }).pipe(Effect.provideService(FetchHttpClient.Fetch, fakeFetch), services.runPromise));

test("writes what each key of an action file can read", () =>
  Effect.gen(function* regeneratedForActions() {
    const table = yield* actionAvailability;

    expect(table).toStrictEqual(committedAction);
  }).pipe(Effect.provideService(FetchHttpClient.Fetch, fakeFetch), services.runPromise));

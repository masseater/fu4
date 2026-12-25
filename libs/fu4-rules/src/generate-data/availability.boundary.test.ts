import { Array as Arr, Effect, ManagedRuntime, Option, Record as Rec, pipe } from "effect";
import { FetchHttpClient } from "effect/http";
import { afterAll, expect, test } from "vite-plus/test";

import committed from "#/upstream/availability.json" with { type: "json" };

import { availability } from "./availability.ts";
import type { Availability } from "./availability.ts";
import { CONTEXTS, WORKFLOW_PARSER_SCHEMA } from "./sources.ts";

/** @hime5 fu4-rules.test.availability.services */
const services = ManagedRuntime.make(FetchHttpClient.layer);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.availability.undocumented */
const UNDOCUMENTED: readonly string[] = [
  "jobs.<job_id>.cancel-timeout-minutes",
  "jobs.<job_id>.environment.name",
  "jobs.<job_id>.services.<service_id>",
  "jobs.<job_id>.snapshot.if",
];

/** @hime5 fu4-rules.test.availability.job-contexts */
const JOB_CONTEXTS = ["github", "inputs", "vars", "needs", "strategy", "matrix"];

/** @hime5 fu4-rules.test.availability.parser-schema */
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

const rowOf = ([key, { contexts, functions }]: readonly [string, Availability]): string =>
  `| \`${key}\` | \`${Arr.join(contexts, ", ")}\` | ${Arr.join(functions, ", ")} |`;

/** @hime5 fu4-rules.test.availability.documentation */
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

/** @hime5 fu4-rules.test.availability.responses */
const RESPONSES: Readonly<Record<string, () => Response>> = {
  [CONTEXTS]: () => new Response(DOCUMENTATION),
  [WORKFLOW_PARSER_SCHEMA]: () => Response.json(PARSER_SCHEMA),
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

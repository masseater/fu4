import { Array as Arr, Effect, ManagedRuntime, Option, Record as Rec, pipe } from "effect";
import { FetchHttpClient } from "effect/http";
import { afterAll, expect, test } from "vite-plus/test";

import { contexts } from "./contexts.ts";
import { CONTEXTS, RUNNER_GITHUB_CONTEXT } from "./sources.ts";

/** @hime5 fu4-github-data.test.contexts.services */
const services = ManagedRuntime.make(FetchHttpClient.layer);

afterAll(() => services.dispose());

/** @hime5 fu4-github-data.test.contexts.documentation */
const DOCUMENTATION = Arr.join(
  [
    "| Property name | Type | Description |",
    "| ---- | ---- | ---- |",
    "| `runner.os` | `string` | The operating system. |",
  ],
  "\n",
);

/** @hime5 fu4-github-data.test.contexts.runner-source */
const RUNNER_SOURCE = `private readonly HashSet<string> _contextEnvAllowlist = new()
{
    "actor",
    "",
    "sha",
};
private const string Other = "not_listed";
`;

/** @hime5 fu4-github-data.test.contexts.responses */
const RESPONSES: Readonly<Record<string, string>> = {
  [CONTEXTS]: DOCUMENTATION,
  [RUNNER_GITHUB_CONTEXT]: RUNNER_SOURCE,
};

const fakeFetch: typeof globalThis.fetch = (input) =>
  pipe(
    Rec.get(RESPONSES, new Request(input).url),
    Option.match({
      onNone: () => Response.error(),
      onSome: (body) => new Response(body),
    }),
    (response) => Promise.resolve(response),
  );

test("adds each name that the runner quotes in its allowlist to the documented contexts", () =>
  Effect.gen(function* regenerated() {
    const tree = yield* contexts;

    expect(tree).toStrictEqual({
      runner: { os: "string" },
      github: { actor: "string", sha: "string" },
    });
  }).pipe(Effect.provideService(FetchHttpClient.Fetch, fakeFetch), services.runPromise));

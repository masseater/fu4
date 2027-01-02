import { Array as Arr, Deferred, Effect, Option, Redacted, pipe } from "effect";

import { GitHubError, githubToken } from "#/github/index.ts";
import type { GitHubEffect } from "#/github/index.ts";
import type { GitHubClient } from "#/lookups/index.ts";

import { startClient } from "./platform.ts";

/** @hime5 fu4-github-client.repositories.key-separator */
const SEPARATOR = "\u0000";

/** @hime5 fu4-github-client.repositories.no-token */
const NO_TOKEN =
  "there is no GitHub token, so set ZIZMOR_GITHUB_TOKEN, GH_TOKEN or GITHUB_TOKEN, or leave out online: true";

/** @hime5 fu4-github-client.repositories.clients */
const clients = new Map<string, Deferred.Deferred<GitHubClient>>();

const fresh = (key: string, start: Effect.Effect<GitHubClient>): Effect.Effect<GitHubClient> => {
  const deferred = Deferred.makeUnsafe<GitHubClient>();
  clients.set(key, deferred);
  return Effect.tap(start, (client) => Deferred.succeed(deferred, client));
};

const clientFor =
  (root: string) =>
  (token: Redacted.Redacted): Effect.Effect<GitHubClient> => {
    const key = pipe([root, Redacted.value(token)], Arr.join(SEPARATOR));
    return Option.match(Option.fromNullishOr(clients.get(key)), {
      onSome: Deferred.await,
      onNone: () => fresh(key, startClient(root)(token)),
    });
  };

export const githubFor = (root: string): GitHubEffect<GitHubClient> =>
  githubToken.pipe(
    Effect.mapError(() => GitHubError.make({ message: NO_TOKEN })),
    Effect.flatMap(clientFor(root)),
  );

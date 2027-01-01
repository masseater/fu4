import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import type { Redacted } from "effect";

import {
  GitHubError,
  NOT_FOUND,
  apiRequest,
  githubToken,
  isOk,
  textOf,
  transport,
  unexpected,
} from "#/github/index.ts";
import type { Exchange, GitHubEffect, Transport } from "#/github/index.ts";

import type { Pinned } from "./spec.ts";

/** @hime5 fu4-github-client.pinned.files */
export type Files = Arr.NonEmptyReadonlyArray<string>;

type Explain = typeof unexpected;

/** @hime5 fu4-github-client.pinned.raw */
const RAW = "https://raw.githubusercontent.com";

/** @hime5 fu4-github-client.pinned.missing */
const MISSING =
  "the commit does not exist, its number is of an annotated tag, or the repository is private and needs a token in GH_TOKEN";

const encoded = (file: string): string =>
  pipe(Str.split("/")(file), Arr.map(encodeURIComponent), Arr.join("/"));

const publicFile =
  ({ slug, commit }: Pinned) =>
  (file: string): Exchange => ({
    method: "GET",
    url: `${RAW}/${slug}/${commit}/${encoded(file)}`,
    headers: {},
    body: Option.none(),
  });

const privateFile =
  ({ slug, commit }: Pinned, token: Redacted.Redacted) =>
  (file: string): Exchange =>
    apiRequest({
      token,
      path: `/repos/${slug}/contents/${encoded(file)}`,
      query: { ref: commit },
      accept: "application/vnd.github.raw+json",
    });

const publicly: Explain = (url) => (reply) => {
  const error = unexpected(url)(reply);
  if (reply.status === NOT_FOUND) {
    return GitHubError.make({ message: `${error.message}: ${MISSING}` });
  }
  return error;
};

const firstFound =
  (send: Transport, explain: Explain) =>
  ([exchange, ...others]: Arr.NonEmptyReadonlyArray<Exchange>): GitHubEffect<string> =>
    Effect.flatMap(send(exchange), (reply) => {
      if (isOk(reply)) {
        return Effect.succeed(textOf(reply));
      }
      if (reply.status === NOT_FOUND && Arr.isReadonlyArrayNonEmpty(others)) {
        return firstFound(send, explain)(others);
      }
      return Effect.fail(explain(exchange.url)(reply));
    });

const asking =
  (send: Transport, explain: Explain) =>
  (files: Files, requestFor: (file: string) => Exchange): GitHubEffect<string> =>
    pipe(files, Arr.map(requestFor), firstFound(send, explain));

/** @internal */
export const fetched = Effect.fn(function* fetched(pinned: Pinned, files: Files) {
  const send = yield* transport;
  const token = yield* Effect.option(githubToken);
  const found = asking(send, publicly)(files, publicFile(pinned));
  return yield* Option.match(token, {
    onNone: () => found,
    onSome: (given) =>
      found.pipe(
        Effect.catch((error) =>
          asking(send, unexpected)(files, privateFile(pinned, given)).pipe(
            Effect.mapError(({ message }) =>
              GitHubError.make({ message: `${error.message}; with the token, ${message}` }),
            ),
          ),
        ),
      ),
  });
});

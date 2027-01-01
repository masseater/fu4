import { Effect, Option, Schedule } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientResponse } from "effect/http";

import { GitHubError } from "./error.ts";
import type { GitHubEffect } from "./error.ts";

/** @hime5 fu4-github-client.github.exchange */
export interface Exchange {
  readonly method: "GET" | "POST";
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Option.Option<{ readonly bytes: Uint8Array; readonly type: string }>;
}

/** @hime5 fu4-github-client.github.reply */
export interface Reply {
  readonly status: number;
  readonly bytes: Uint8Array;
}

/** @hime5 fu4-github-client.github.transport */
export type Transport = (exchange: Exchange) => GitHubEffect<Reply>;

/** @hime5 fu4-github-client.github.user-agent */
export const AGENT = "fu4-rules";

/** @hime5 fu4-github-client.github.retries */
const RETRIES = 5;

/** @hime5 fu4-github-client.github.first-wait */
const FIRST_WAIT = "1 second";

/** @hime5 fu4-github-client.github.longest-wait */
const LONGEST_WAIT = "10 seconds";

/** @hime5 fu4-github-client.github.retry-schedule */
const RETRY_SCHEDULE = Schedule.exponential(FIRST_WAIT).pipe(
  Schedule.jittered,
  Schedule.upTo({ times: RETRIES }),
  Schedule.while(HttpClient.retryAfterAtMost(LONGEST_WAIT)),
);

/** @hime5 fu4-github-client.github.ok-floor */
const OK_FLOOR = 200;

/** @hime5 fu4-github-client.github.ok-ceiling */
const OK_CEILING = 300;

/** @hime5 fu4-github-client.github.not-found */
export const NOT_FOUND = 404;

/** @hime5 fu4-github-client.github.utf8-decoder */
const decoder = new TextDecoder();

export const isOk = (reply: Reply): boolean =>
  reply.status >= OK_FLOOR && reply.status < OK_CEILING;

export const textOf = (reply: Reply): string => decoder.decode(reply.bytes);

export const unexpected =
  (url: string) =>
  (reply: Reply): GitHubError =>
    GitHubError.make({ message: `GitHub responded with ${reply.status} for ${url}` });

const failure = (cause: { readonly message: string }): GitHubError =>
  GitHubError.make({ message: cause.message });

const requestOf = (exchange: Exchange): HttpClientRequest.HttpClientRequest => {
  const base = HttpClientRequest.make(exchange.method)(exchange.url).pipe(
    HttpClientRequest.setHeaders({ ...exchange.headers, "User-Agent": AGENT }),
  );
  return Option.match(exchange.body, {
    onNone: () => base,
    onSome: ({ bytes, type }) => HttpClientRequest.bodyUint8Array(base, bytes, type),
  });
};

const replyOf = (
  response: HttpClientResponse.HttpClientResponse,
): Effect.Effect<Reply, GitHubError> =>
  response.arrayBuffer.pipe(
    Effect.mapBoth({
      onSuccess: (buffer) => ({ status: response.status, bytes: new Uint8Array(buffer) }),
      onFailure: failure,
    }),
  );

const transportOf =
  (client: HttpClient.HttpClient): Transport =>
  (exchange) =>
    client.execute(requestOf(exchange)).pipe(
      Effect.mapError(failure),
      Effect.flatMap(replyOf),
      Effect.withSpan("fu4.github.request", {
        attributes: { "http.request.method": exchange.method, "url.full": exchange.url },
      }),
    );

/**
 * @hime5 fu4-github-client.github.with-retries
 * @internal
 */
export const transport: Effect.Effect<Transport, never, HttpClient.HttpClient> =
  HttpClient.HttpClient.pipe(
    Effect.map(
      HttpClient.retryTransient({ retryOn: "errors-and-responses", schedule: RETRY_SCHEDULE }),
    ),
    Effect.map(transportOf),
  );

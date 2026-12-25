import { Effect } from "effect";
import type { Option, Redacted, Schema } from "effect";

import { GitHubError, NOT_FOUND, apiRequest, isOk, textOf, unexpected } from "#/github/index.ts";
import type { GitHubEffect, Reply, Transport } from "#/github/index.ts";

/** @hime5 fu4-rules.audit-workflows-rest.web */
export const WEB = "https://github.com";

/** @hime5 fu4-rules.audit-workflows-rest.session */
export interface Session {
  readonly token: Redacted.Redacted;
  readonly transport: Transport;
}

export type Decode<Value> = (text: string) => Effect.Effect<Value, Schema.SchemaError>;

export const inaccessible = (slug: string): GitHubError =>
  GitHubError.make({ message: `can't access ${slug}: missing or you have no access` });

export const apiGet =
  ({ token, transport }: Session) =>
  (path: string, query: Readonly<Record<string, string>>): GitHubEffect<Reply> =>
    transport(apiRequest({ token, path, query, accept: "application/vnd.github+json" }));

export const decoded =
  <Value>(decode: Decode<Value>) =>
  (reply: Reply): GitHubEffect<Value> => {
    if (!isOk(reply)) {
      return Effect.fail(unexpected("the GitHub API")(reply));
    }
    return decode(textOf(reply)).pipe(
      Effect.mapError((issue) => GitHubError.make({ message: issue.message })),
    );
  };

export const unlessMissing =
  <Value>(read: (reply: Reply) => GitHubEffect<Value>) =>
  (reply: Reply): GitHubEffect<Option.Option<Value>> => {
    if (reply.status === NOT_FOUND) {
      return Effect.succeedNone;
    }
    return Effect.asSome(read(reply));
  };

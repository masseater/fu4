import { Array as Arr, Effect, Option, Redacted, Result, String as Str, pipe } from "effect";

import { lsRefsRequest, parseLsRefs } from "#/git-protocol/index.ts";
import type { RemoteRef } from "#/git-protocol/index.ts";
import { AGENT, GitHubError, NOT_FOUND, isOk, unexpected } from "#/github/index.ts";
import type { GitHubEffect, Reply } from "#/github/index.ts";
import type { NamedRef, RepoRefs } from "#/model/index.ts";

import { WEB, inaccessible } from "./rest.ts";
import type { Session } from "./rest.ts";

/** @hime5 fu4-github-client.repositories.heads-prefix */
const HEADS = "refs/heads/";

/** @hime5 fu4-github-client.repositories.tags-prefix */
const TAGS = "refs/tags/";

/** @hime5 fu4-github-client.repositories.peeled-suffix */
const PEELED = "^{}";

/** @hime5 fu4-github-client.repositories.slice-start */
const START = 0;

/** @hime5 fu4-github-client.repositories.ls-refs-request */
const REQUEST = lsRefsRequest(AGENT, "sha1");

/** @hime5 fu4-github-client.repositories.sha-256-request */
const SHA_256_REQUEST = lsRefsRequest(AGENT, "sha256");

/** @hime5 fu4-github-client.repositories.empty */
const EMPTY = 0;

const basic = (token: Redacted.Redacted): string =>
  `Basic ${Buffer.from(`x-access-token:${Redacted.value(token)}`).toString("base64")}`;

const named =
  (prefix: string) =>
  (refs: readonly RemoteRef[]): readonly NamedRef[] =>
    pipe(
      refs,
      Arr.filter((ref) => Str.startsWith(prefix)(ref.name)),
      Arr.map((ref) => ({ name: Str.slice(prefix.length)(ref.name), commit: ref.oid })),
    );

const isPeeled = (tag: NamedRef): boolean => Str.endsWith(PEELED)(tag.name);

const unpeeled = (tag: NamedRef): NamedRef => {
  if (!isPeeled(tag)) {
    return tag;
  }
  return { name: Str.slice(START, tag.name.length - PEELED.length)(tag.name), commit: tag.commit };
};

const tagsOf = (refs: readonly RemoteRef[]): readonly NamedRef[] => {
  const all = named(TAGS)(refs);
  const annotated = new Set(
    pipe(
      all,
      Arr.filter(isPeeled),
      Arr.map((tag) => unpeeled(tag).name),
    ),
  );
  return pipe(
    all,
    Arr.filter((tag) => isPeeled(tag) || !annotated.has(tag.name)),
    Arr.map(unpeeled),
  );
};

const refsOf = (refs: readonly RemoteRef[]): RepoRefs => ({
  branches: named(HEADS)(refs),
  tags: tagsOf(refs),
});

/** @hime5 fu4-github-client.repositories.unauthorized */
const UNAUTHORIZED = 401;

const parsed =
  (slug: string, url: string) =>
  (reply: Reply): GitHubEffect<Option.Option<RepoRefs>> => {
    if (reply.status === NOT_FOUND) {
      return Effect.succeedNone;
    }
    if (reply.status === UNAUTHORIZED) {
      return Effect.fail(inaccessible(slug));
    }
    if (!isOk(reply)) {
      return Effect.fail(unexpected(url)(reply));
    }
    return Result.match(parseLsRefs(reply.bytes), {
      onFailure: (message) => Effect.fail(GitHubError.make({ message })),
      onSuccess: (refs) => Effect.succeedSome(refsOf(refs)),
    });
  };

/** @hime5 fu4-github-client.repositories.protocol-header */
const PROTOCOL = { "Git-Protocol": "version=2" } as const;

const upload =
  (session: Session, url: string, bytes: Uint8Array) =>
  (headers: Readonly<Record<string, string>>): GitHubEffect<Reply> =>
    session.transport({
      method: "POST",
      url,
      headers: { ...PROTOCOL, ...headers },
      body: Option.some({ bytes, type: "application/x-git-upload-pack-request" }),
    });

const authorized = (session: Session, url: string, bytes: Uint8Array): GitHubEffect<Reply> => {
  const send = upload(session, url, bytes);
  return send({ Authorization: basic(session.token) }).pipe(
    Effect.filterOrElse(
      (reply) => reply.status !== UNAUTHORIZED,
      () => send({}),
    ),
  );
};

const refusesFormat = (reply: Reply): boolean => isOk(reply) && reply.bytes.length === EMPTY;

export const listRefs =
  (session: Session) =>
  (slug: string): GitHubEffect<Option.Option<RepoRefs>> => {
    const url = `${WEB}/${slug}.git/git-upload-pack`;
    return authorized(session, url, REQUEST).pipe(
      Effect.filterOrElse(
        (reply) => !refusesFormat(reply),
        () => authorized(session, url, SHA_256_REQUEST),
      ),
      Effect.flatMap(parsed(slug, url)),
    );
  };

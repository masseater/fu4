import { Array as Arr, Cache, Effect, Option, Schema } from "effect";

import { isOk } from "#/github/index.ts";
import type { GitHubEffect, Reply } from "#/github/index.ts";
import type { GitHubClient, RepoRefs } from "#/model/index.ts";

import { advisoriesFor, vulnerabilitiesWith } from "./advisories.ts";
import { impostorCheck } from "./impostor.ts";
import type { FastPath } from "./impostor.ts";
import type { Reachability } from "./reachability.ts";
import { listRefs } from "./refs.ts";
import { WEB, apiGet, decoded, inaccessible, unlessMissing } from "./rest.ts";
import type { Session } from "./rest.ts";

/** @hime5 fu4-github-client.repositories.pair */
type Pair = readonly [string, string];

type Lookup<Key, Value, Failure> = (key: Key) => Effect.Effect<Value, Failure>;

/** @hime5 fu4-github-client.repositories.cache-capacity */
const CAPACITY = Number.MAX_SAFE_INTEGER;

/** @hime5 fu4-github-client.repositories.no-query */
const NO_QUERY = {};

/** @hime5 fu4-github-client.repositories.repo */
const Repo = Schema.Struct({ default_branch: Schema.String });

/** @hime5 fu4-github-client.repositories.tag-lookup */
const TagLookup = Schema.Struct({
  object: Schema.Struct({ sha: Schema.String, type: Schema.Literals(["commit", "tag"]) }),
});

/** @hime5 fu4-github-client.repositories.comparison */
const Comparison = Schema.Struct({
  status: Schema.Literals(["ahead", "behind", "diverged", "identical"]),
});

/** @hime5 fu4-github-client.repositories.branch-commits */
const BranchCommits = Schema.Struct({
  branches: Schema.Array(Schema.Struct({ branch: Schema.String })),
  tags: Schema.Array(Schema.String),
});

const decodeTag = Schema.decodeEffect(Schema.fromJsonString(TagLookup));

const decodeComparison = Schema.decodeEffect(Schema.fromJsonString(Comparison));

const readRepo = decoded(Schema.decodeEffect(Schema.fromJsonString(Repo)));

const readTag = unlessMissing(decoded(decodeTag));

const readComparison = unlessMissing(decoded(decodeComparison));

const readBranchCommits = decoded(Schema.decodeEffect(Schema.fromJsonString(BranchCommits)));

const cached = <Key, Value, Failure>(
  lookup: Lookup<Key, Value, Failure>,
): Effect.Effect<Lookup<Key, Value, Failure>> =>
  Effect.map(
    Cache.make({ lookup, capacity: CAPACITY }),
    (cache) =>
      (key: Key): Effect.Effect<Value, Failure> =>
        Cache.get(cache, key),
  );

const peelWith =
  (session: Session) =>
  ([slug, sha]: Pair): GitHubEffect<string> => {
    const step = (current: string): GitHubEffect<string> =>
      apiGet(session)(`/repos/${slug}/git/tags/${current}`, NO_QUERY).pipe(
        Effect.flatMap(readTag),
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeed(current),
            onSome: ({ object }) => {
              if (object.type === "commit") {
                return Effect.succeed(object.sha);
              }
              return step(object.sha);
            },
          }),
        ),
      );
    return step(sha);
  };

const fastPathOf = (reply: Reply): Effect.Effect<FastPath> => {
  if (!isOk(reply)) {
    return Effect.succeed("unknown");
  }
  return readBranchCommits(reply).pipe(
    Effect.map((found): FastPath => {
      if (Arr.isReadonlyArrayEmpty(found.branches) && Arr.isReadonlyArrayEmpty(found.tags)) {
        return "absent";
      }
      return "contained";
    }),
    Effect.orElseSucceed((): FastPath => "unknown"),
  );
};

const branchCommitsWith = (session: Session): Lookup<Pair, FastPath, never> => {
  let isBlocked = false;
  return ([slug, sha]) => {
    if (isBlocked) {
      return Effect.succeed("unknown");
    }
    return session
      .transport({
        method: "GET",
        url: `${WEB}/${slug}/branch_commits/${sha}`,
        headers: { Accept: "application/json" },
        body: Option.none(),
      })
      .pipe(
        Effect.flatMap(fastPathOf),
        Effect.orElseSucceed((): FastPath => "unknown"),
        Effect.tap((found) =>
          Effect.sync(() => {
            isBlocked ||= found === "unknown";
          }),
        ),
      );
  };
};

const isContained = (comparison: Option.Option<typeof Comparison.Type>): boolean =>
  Option.exists(comparison, ({ status }) => status === "behind" || status === "identical");

const containsWith =
  (session: Session) =>
  ([slug, range]: Pair): GitHubEffect<boolean> =>
    apiGet(session)(`/repos/${slug}/compare/${range}`, NO_QUERY).pipe(
      Effect.flatMap(readComparison),
      Effect.map(isContained),
    );

const repoWith =
  (session: Session) =>
  (slug: string): GitHubEffect<typeof Repo.Type> =>
    apiGet(session)(`/repos/${slug}`, NO_QUERY).pipe(Effect.flatMap(readRepo));

const present =
  (slug: string) =>
  (found: Option.Option<RepoRefs>): GitHubEffect<RepoRefs> =>
    Effect.fromOption(found).pipe(Effect.mapError(() => inaccessible(slug)));

export const makeClient = Effect.fn(function* makeClient(
  session: Session,
  reachability: Reachability,
) {
  const refs = yield* cached(listRefs(session));
  const repo = yield* cached(repoWith(session));
  const peeled = yield* cached(peelWith(session));
  const branchCommits = yield* cached(branchCommitsWith(session));
  const contains = yield* cached(containsWith(session));
  const vulnerabilities = yield* cached(vulnerabilitiesWith(session));
  const accessible: GitHubClient["refs"] = (slug) => Effect.flatMap(refs(slug), present(slug));
  const client: GitHubClient = {
    refs: accessible,
    exists: (slug) => Effect.map(refs(slug), Option.isSome),
    advisories: (slug) => (version) =>
      Effect.flatMap(vulnerabilities(slug), advisoriesFor(slug, version)),
    isImpostor: impostorCheck({
      refs: accessible,
      defaultBranch: (slug) => Effect.map(repo(slug), (found) => found.default_branch),
      peeled: (slug) => (sha) => peeled([slug, sha]),
      branchCommits: (slug) => (sha) => branchCommits([slug, sha]),
      contains: (slug) => (base, head) => contains([slug, `${base}...${head}`]),
      reachability,
    }),
  };
  return client;
});

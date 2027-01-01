import { Array as Arr, Effect, Schema, pipe } from "effect";

import type { GitHubEffect } from "#/github/index.ts";
import type { GitHubClient, RepoRefs } from "#/model/index.ts";

import type { Reachability } from "./reachability.ts";

/** @hime5 fu4-github-client.repositories.fast-path */
export type FastPath = "contained" | "absent" | "unknown";

/** @hime5 fu4-github-client.repositories.commit-lookups */
export interface CommitLookups extends Pick<GitHubClient, "refs"> {
  readonly defaultBranch: (slug: string) => GitHubEffect<string>;
  readonly peeled: (slug: string) => (sha: string) => GitHubEffect<string>;
  readonly branchCommits: (slug: string) => (sha: string) => Effect.Effect<FastPath>;
  readonly contains: (slug: string) => (base: string, head: string) => GitHubEffect<boolean>;
  readonly reachability: Reachability;
}

/** @hime5 fu4-github-client.repositories.determination */
type Determination = "impostor" | "genuine" | "unknown";

const taggedError = Schema.TaggedError;

class Found extends taggedError<Found, { readonly brand: unique symbol }>()("Found", {}) {}

/** @hime5 fu4-github-client.repositories.compare-concurrency */
const COMPARE_CONCURRENCY = { concurrency: 8 } as const;

const listed =
  (refs: RepoRefs) =>
  (sha: string): boolean =>
    pipe(
      [...refs.tags, ...refs.branches],
      Arr.some((ref) => ref.commit === sha),
    );

const fromFastPath = (found: FastPath): Determination => {
  if (found === "absent") {
    return "impostor";
  }
  if (found === "contained") {
    return "genuine";
  }
  return "unknown";
};

const fastPaths =
  (lookups: CommitLookups, slug: string, refs: RepoRefs) =>
  (sha: string): GitHubEffect<Determination> => {
    if (listed(refs)(sha)) {
      return Effect.succeed("genuine");
    }
    return Effect.map(lookups.branchCommits(slug)(sha), fromFastPath);
  };

const stopIf = (found: boolean): Effect.Effect<void, Found> => {
  if (found) {
    return Effect.fail(Found.make({}));
  }
  return Effect.void;
};

const anyContains = (checks: readonly (() => GitHubEffect<boolean>)[]): GitHubEffect<boolean> =>
  Effect.forEach(checks, (each) => Effect.flatMap(each(), stopIf), COMPARE_CONCURRENCY).pipe(
    Effect.as(false),
    Effect.catchTag("Found", () => Effect.succeed(true)),
  );

const slowPath =
  (lookups: CommitLookups, slug: string, refs: RepoRefs) =>
  (sha: string): GitHubEffect<boolean> => {
    const contains = (base: string) => (): GitHubEffect<boolean> =>
      lookups.contains(slug)(base, sha);
    return Effect.flatMap(lookups.defaultBranch(slug), (main) =>
      Effect.flatMap(contains(`refs/heads/${main}`)(), (found) => {
        if (found) {
          return Effect.succeed(true);
        }
        return anyContains([
          ...pipe(
            refs.branches,
            Arr.filter((branch) => branch.name !== main),
            Arr.map((branch) => contains(`refs/heads/${branch.name}`)),
          ),
          ...pipe(
            refs.tags,
            Arr.map((tag) => contains(`refs/tags/${tag.name}`)),
          ),
        ]);
      }),
    );
  };

const peeledFastPath =
  (quick: (sha: string) => GitHubEffect<Determination>, sha: string) =>
  (commit: string): GitHubEffect<Determination> => {
    if (commit === sha) {
      return Effect.succeed("unknown");
    }
    return quick(commit);
  };

const determined = Effect.fn(function* determined(
  lookups: CommitLookups,
  slug: string,
  sha: string,
) {
  const refs = yield* lookups.refs(slug);
  const quick = fastPaths(lookups, slug, refs);
  const first = yield* quick(sha);
  if (first !== "unknown") {
    return first === "impostor";
  }
  const commit = yield* lookups.peeled(slug)(sha);
  const second = yield* peeledFastPath(quick, sha)(commit);
  if (second !== "unknown") {
    return second === "impostor";
  }
  return !(yield* slowPath(lookups, slug, refs)(commit));
});

const rememberUnless =
  (lookups: CommitLookups, slug: string, sha: string) =>
  (impostor: boolean): Effect.Effect<void> => {
    if (impostor) {
      return Effect.void;
    }
    return lookups.reachability.remember(slug)(sha);
  };

export const impostorCheck =
  (lookups: CommitLookups): GitHubClient["isImpostor"] =>
  (slug) =>
  (sha) =>
    lookups.reachability
      .known(slug)(sha)
      .pipe(
        Effect.flatMap((reachable) => {
          if (reachable) {
            return Effect.succeed(false);
          }
          return determined(lookups, slug, sha).pipe(
            Effect.tap(rememberUnless(lookups, slug, sha)),
          );
        }),
      );

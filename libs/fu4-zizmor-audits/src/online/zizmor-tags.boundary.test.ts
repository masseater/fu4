import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import type { NamedRef, RepoRefs } from "@r_masseater/fu4-github-client/lookups";
import { AS_RECORDED, verdictOf, zizmorUnits } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { Array as Arr, Effect, ManagedRuntime, Schema, Option, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { usesRef } from "#/uses/index.ts";
import type { RepoRef } from "#/uses/index.ts";

import { longestTag } from "./index.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.tag */
const Tag = Schema.Tuple([Schema.String, Schema.String]);

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.tag-case */
const TagCase = Schema.Struct({
  id: Schema.String,
  tags: Schema.Array(Tag),
  subpath: Schema.NullOr(Schema.String),
  commit: Schema.String,
  result: Schema.NullOr(Schema.String),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    bestTag: Schema.Array(TagCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

type Case<Kind extends keyof Units> = Units[Kind][number];

const tagOf = ([name, commit]: readonly [string, string]): NamedRef => ({
  name,
  commit,
});

const answering = (tags: readonly NamedRef[]) => (): GitHubEffect<RepoRefs> =>
  Effect.succeed({ branches: [], tags });

const refIn = (subpath: Option.Option<string>): RepoRef =>
  usesRef({
    type: "repository",
    raw: "o/r@main",
    owner: "o",
    repo: "r",
    slug: "o/r",
    subpath,
    gitRef: "main",
  });

const tag = ({ id, tags, subpath, commit, result }: Case<"bestTag">): GitHubEffect<Outcome> => {
  const named = pipe(tags, Arr.map(tagOf));
  const ref = refIn(Option.fromNullishOr(subpath));
  return pipe(
    longestTag({ refs: answering(named) })(ref)(commit),
    Effect.map(Option.map((best) => best.name)),
    Effect.map((have) => ({ id, want: result, have: Option.getOrNull(have) })),
  );
};

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.in-order */
const IN_ORDER = { concurrency: 1 } as const;

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for tags", () =>
  Effect.gen(function* matchesZizmorTags() {
    const units = yield* recorded;
    const outcomes = yield* Effect.forEach(units.bestTag, tag, IN_ORDER);

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

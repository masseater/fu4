import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import type { NamedRef, RepoRefs } from "@r_masseater/fu4-github-client/lookups";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import { array, constantFrom, record } from "fast-check";

import { usesRef } from "#/uses/index.ts";
import type { RepoRef } from "#/uses/index.ts";

import { longestTag } from "./index.ts";

/** @hime5 fu4-zizmor-audits.test.github-refs.runs */
const RUNS = 400;

/** @hime5 fu4-zizmor-audits.test.github-refs.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-zizmor-audits.test.github-refs.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-zizmor-audits.test.github-refs.tag */
const TAG = "tag";

/** @hime5 fu4-zizmor-audits.test.github-refs.no-name */
const NO_NAME = "none";

/** @hime5 fu4-zizmor-audits.test.github-refs.root */
const ROOT = "";

/** @hime5 fu4-zizmor-audits.test.github-refs.named */
interface Named {
  readonly folder: string;
  readonly version: string;
  readonly commit: string;
}

/** @hime5 fu4-zizmor-audits.test.github-refs.plan */
interface Plan {
  readonly tags: readonly Named[];
  readonly subpath: string;
  readonly commit: string;
}

const nameOf = ({ folder, version }: Named): string => `${folder}${version}`;

const isUnder = (subpath: string, { folder }: Named): boolean => {
  if (subpath === ROOT || folder === ROOT) {
    return subpath === folder;
  }
  return folder === `${subpath}/` || `stash/${folder}` === `${subpath}/`;
};

const longest = (tags: readonly Named[]): string => {
  const names = pipe(tags, Arr.map(nameOf));
  return pipe(
    names,
    Arr.findLast((name) =>
      pipe(
        names,
        Arr.every((other) => other.length <= name.length),
      ),
    ),
    Option.getOrElse(() => NO_NAME),
  );
};

const chosen = ({ tags, subpath, commit }: Plan): string => {
  const onCommit = pipe(
    tags,
    Arr.filter((tag) => tag.commit === commit),
  );
  const under = pipe(
    onCommit,
    Arr.filter((tag) => isUnder(subpath, tag)),
  );
  if (Arr.isReadonlyArrayEmpty(under)) {
    return longest(onCommit);
  }
  return longest(under);
};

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

/** @hime5 fu4-zizmor-audits.test.github-refs.tag-arbitrary */
const tag = record({
  folder: constantFrom(ROOT, "save/", "restore/", "stash/save/"),
  version: constantFrom("v1", "v2", "v1.0.0", "v1.2.3"),
  commit: constantFrom("abcd", "beef"),
});

oracleProperty<Plan, readonly Observation[]>({
  id: "fu4-rules.github-refs.best-tag",
  owns: ["src/online/github-refs.ts#longestTag"],
  law: {
    statement:
      "Among the tags on a commit, longestTag prefers the tags in the folder that the subpath or its last part names, or the tags in no folder when there is no subpath. Of the tags it prefers equally, it takes the longest, and of equally long ones the last.",
    authority: "best_tag_for_commit of zizmor",
    limits: "Folders of one or two parts.",
  },
  histories: {
    arbitrary: record({
      tags: array(tag, { maxLength: 8 }),
      subpath: constantFrom(ROOT, "save", "stash/save", "stash/restore", "pelican"),
      commit: constantFrom("abcd", "beef"),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => [{ checkpoint: TAG, value: chosen(plan) }],
  driver: ({ tags, subpath, commit }, observe) => {
    const named = pipe(
      tags,
      Arr.map((each) => ({ name: nameOf(each), commit: each.commit })),
    );
    const folder = pipe(Option.some(subpath), Option.filter(Str.isNonEmpty));
    return pipe(
      longestTag({ refs: answering(named) })(refIn(folder))(commit),
      Effect.map(Option.match({ onNone: () => NO_NAME, onSome: ({ name }) => name })),
      Effect.flatMap((name) =>
        Effect.sync(() => {
          observe(TAG, name);
        }),
      ),
      Effect.runPromise,
    );
  },
  check: (_plan, observations, expected) =>
    differs(TAG, "preferred tag", observations, expected) ?? pass,
});

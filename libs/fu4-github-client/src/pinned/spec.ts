import { COMMIT } from "@r_masseater/fu4-rule-kit/uses";
import { groupsOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, String as Str, pipe } from "effect";

/** @hime5 fu4-github-client.pinned.called */
const CALLED = /^(?<slug>[\w-]+\/[\w.-]+)(?<path>\/.*)?$/u;

/** @hime5 fu4-github-client.pinned.pinned */
export interface Pinned {
  readonly spec: string;
  readonly slug: string;
  readonly path: string;
  readonly commit: string;
}

const cleanPath = (path: string): string =>
  pipe(Str.split("/")(path), Arr.filter(Str.isNonEmpty), Arr.join("/"));

export const pinnedOf = (spec: string): Option.Option<Pinned> => {
  const [called, commit = "", ...more] = Str.split("@")(spec);
  return pipe(
    groupsOf(CALLED)(called),
    Option.filter(() => COMMIT.test(commit) && Arr.isReadonlyArrayEmpty(more)),
    Option.map(({ slug = "", path = "" }) => ({ spec, slug, path: cleanPath(path), commit })),
  );
};

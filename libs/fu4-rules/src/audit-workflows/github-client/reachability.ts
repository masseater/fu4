import { Array as Arr, Effect, String as Str, pipe } from "effect";

import type { Reachability } from "#/audit-workflows/github.ts";

/** @hime5 fu4-rules.reachability.cache-file */
export const REACHABLE_FILE = [
  "node_modules",
  ".cache",
  "fu4",
  "zizmor-reachable-commits.txt",
] as const;

const keyOf = (host: string, slug: string, commit: string): string =>
  Str.toLowerCase(`${host} ${slug} ${commit}`);

const linesOf = (text: string): Set<string> =>
  new Set(
    pipe(
      Str.split("\n")(text),
      Arr.filter((line) => Str.isNonEmpty(line)),
    ),
  );

export const reachabilityOf =
  (host: string, append: (line: string) => Effect.Effect<void>) =>
  (saved: string): Reachability => {
    const keys = linesOf(saved);
    return {
      known: (slug) => (commit) => Effect.succeed(keys.has(keyOf(host, slug, commit))),
      remember: (slug) => (commit) => {
        const key = keyOf(host, slug, commit);
        if (keys.has(key)) {
          return Effect.void;
        }
        keys.add(key);
        return append(`${key}\n`);
      },
    };
  };

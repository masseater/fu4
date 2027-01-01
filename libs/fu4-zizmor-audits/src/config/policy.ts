import { Array as Arr, Option, pipe } from "effect";

import { patternMatches, refSlug } from "#/uses/index.ts";
import type { RepoRef, UsesPattern } from "#/uses/index.ts";

import type { UnpinnedUsesPolicies, UsesPolicy } from "./model.ts";

export const policyFor =
  (policies: UnpinnedUsesPolicies) =>
  (ref: RepoRef): readonly [Option.Option<UsesPattern>, UsesPolicy] =>
    pipe(
      refSlug(ref),
      Option.flatMap(({ owner }) => Option.fromNullishOr(policies.tree.get(owner))),
      Option.flatMap(Arr.findFirst(([pattern]) => patternMatches(pattern)(ref))),
      Option.match({
        onNone: () => [Option.none(), policies.fallback] as const,
        onSome: ([pattern, policy]) => [Option.some(pattern), policy] as const,
      }),
    );

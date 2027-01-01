import type { RepositoryUses } from "@r_masseater/fu4-zizmor-documents/common";
import { Array as Arr, Option, pipe } from "effect";

import { patternMatches, usesRef } from "#/uses/index.ts";
import type { UsesPattern } from "#/uses/index.ts";

import type { UnpinnedUsesPolicies, UsesPolicy } from "./model.ts";

export const policyFor =
  (policies: UnpinnedUsesPolicies) =>
  (uses: RepositoryUses): readonly [Option.Option<UsesPattern>, UsesPolicy] =>
    pipe(
      Option.fromNullishOr(policies.tree.get(uses.owner)),
      Option.flatMap(Arr.findFirst(([pattern]) => patternMatches(pattern)(usesRef(uses)))),
      Option.match({
        onNone: () => [Option.none(), policies.fallback] as const,
        onSome: ([pattern, policy]) => [Option.some(pattern), policy] as const,
      }),
    );

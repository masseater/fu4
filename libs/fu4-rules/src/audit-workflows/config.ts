import { Array as Arr, Option, pipe } from "effect";

import type { RepositoryUses } from "#/audit-workflows/common-model.ts";
import type { UnpinnedUsesPolicies, UsesPolicy } from "#/audit-workflows/config-model.ts";

import { patternMatches, usesRef } from "./uses.ts";
import type { UsesPattern } from "./uses.ts";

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

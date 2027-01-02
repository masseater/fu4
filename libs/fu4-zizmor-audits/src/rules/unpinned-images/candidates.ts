import {
  childOf,
  leafExpressions,
  matchesPattern,
} from "@r_masseater/fu4-expression-tree/contexts";
import type { ContextExpr, Spanned } from "@r_masseater/fu4-expression-tree/nodes";
import type { LoE } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import { parseDocker } from "@r_masseater/fu4-zizmor-documents/uses";
import type { DockerUses } from "@r_masseater/fu4-zizmor-documents/uses";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { parseBare } from "#/expressions/index.ts";
import { withinText } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import { hasIndirectExpansions, isStaticExpansion } from "#/views/index.ts";
import type { MatrixView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.unpinned-images.only-leaf */
const ONLY_LEAF = 1;

/** @hime5 fu4-zizmor-audits.unpinned-images.candidate */
export interface Candidate {
  readonly annotation: string;
  readonly location: SymbolicLocation;
}

const concrete = (image: DockerUses, location: SymbolicLocation): Option.Option<Candidate> => {
  if (Str.isEmpty(image.image) || Option.isSome(image.hash)) {
    return Option.none();
  }
  const annotation = Option.match(image.tag, {
    onNone: () => "container image is unpinned",
    onSome: (tag) => {
      if (tag === "latest") {
        return "container image uses the floating 'latest' tag";
      }
      return "container image is not pinned to a SHA256 hash";
    },
  });
  return Option.some({ annotation, location });
};

const opaque = (location: SymbolicLocation): Candidate => ({
  annotation: "container image may be unpinned",
  location,
});

const isMatrix = childOf("matrix");

/** @hime5 fu4-zizmor-audits.unpinned-images.image-at */
export type ImageAt = readonly [LoE<DockerUses>, SymbolicLocation];

const fromMatrix = (
  context: ContextExpr,
  location: SymbolicLocation,
  matrix: MatrixView,
): readonly Candidate[] => {
  const candidates = pipe(
    matrix.expansions,
    Arr.filter(
      (expansion) => matchesPattern(expansion.path)(context) && isStaticExpansion(expansion),
    ),
    Arr.flatMap((expansion) => Option.toArray(concrete(parseDocker(expansion.value), location))),
  );
  if (!hasIndirectExpansions(matrix)) {
    return candidates;
  }
  return [...candidates, opaque(location)];
};

const forLeaf = (
  leaf: Spanned,
  location: SymbolicLocation,
  matrix: Option.Option<MatrixView>,
): readonly Candidate[] => {
  const { expr } = leaf;
  if (expr.type === "literal" && expr.literal.kind === "string") {
    if (Str.isEmpty(expr.literal.value)) {
      return [];
    }
    return Option.toArray(concrete(parseDocker(expr.literal.value), location));
  }
  if (expr.type === "context" && isMatrix(expr)) {
    return Option.match(matrix, {
      onNone: () => [],
      onSome: (view) => fromMatrix(expr, location, view),
    });
  }
  return [opaque(location)];
};

const leafLocation =
  (single: boolean, location: SymbolicLocation) =>
  (leaf: Spanned): SymbolicLocation => {
    if (single) {
      return location;
    }
    return withinText(leaf.origin.raw)(location);
  };

export const candidatesOf =
  (matrix: Option.Option<MatrixView>) =>
  ([image, location]: ImageAt): readonly Candidate[] => {
    if (image.type === "literal") {
      return Option.toArray(concrete(image.value, location));
    }
    return Option.match(parseBare(image.raw), {
      onNone: () => [opaque(location)],
      onSome: (parsed) => {
        const leaves = leafExpressions(parsed);
        const single = leaves.length === ONLY_LEAF;
        return pipe(
          leaves,
          Arr.flatMap((leaf) => forLeaf(leaf, leafLocation(single, location)(leaf), matrix)),
        );
      },
    });
  };

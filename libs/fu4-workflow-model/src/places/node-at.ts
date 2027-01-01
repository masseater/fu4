import { YAML_KIND, lineStartsOf } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, Source, SyntaxNode, YamlKind } from "@r_masseater/fu4-rule-kit/engine";
import {
  isContainer,
  isMapping,
  isSequence,
  namedWhere,
  nodesAt,
} from "@r_masseater/fu4-rule-kit/yamlpath";
import { Array as Arr, Option, pipe } from "effect";

/** @hime5 fu4-workflow-model.places.first */
const FIRST = 1;

/** @hime5 fu4-workflow-model.places.node-place */
export interface NodePlace extends Position {
  readonly kind?: YamlKind;
}

/** @hime5 fu4-workflow-model.places.line-starts */
const lineStarts = new WeakMap<Source, readonly number[]>();

export const offsetOf =
  (source: Source) =>
  ({ line, column }: Position): Option.Option<number> =>
    pipe(
      lineStarts.getOrInsertComputed(source, ({ text }) => lineStartsOf(text)),
      Arr.get(line - FIRST),
      Option.map((start) => start + column - FIRST),
    );

const holds =
  (kind: YamlKind | undefined) =>
  (node: SyntaxNode): boolean => {
    if (kind === YAML_KIND.mapping) {
      return Option.isSome(namedWhere(isMapping)(node));
    }
    if (kind === YAML_KIND.sequence) {
      return Option.isSome(namedWhere(isSequence)(node));
    }
    return true;
  };

export const nodeAt =
  (source: Source) =>
  (place: NodePlace): Option.Option<SyntaxNode> =>
    pipe(
      Option.all([Option.fromNullishOr(source.syntax), offsetOf(source)(place)]),
      Option.flatMap(([root, offset]) =>
        Arr.findLast(
          nodesAt(offset)(root),
          (node) => isContainer(node) && node.start === offset && holds(place.kind)(node),
        ),
      ),
    );

import { lineStartsOf } from "@r_masseater/fu4";
import { Array as Arr, Number as Num, Option, String as Str, pipe } from "effect";

import { YAML_KIND } from "#/engine/index.ts";
import type { Position, Source, SyntaxNode, YamlKind } from "#/engine/index.ts";
import type { Text } from "#/yaml/index.ts";

import {
  endOf,
  isContainer,
  isMapping,
  isQuoted,
  isSequence,
  namedWhere,
  nodesAt,
} from "./nodes.ts";

/** @hime5 fu4-rule-kit.yamlpath.value-length-first */
const FIRST = 1;

/** @hime5 fu4-rule-kit.yamlpath.nothing */
const NOTHING = 0;

/** @hime5 fu4-rule-kit.yamlpath.newline */
const NEWLINE = "\n";

/** @hime5 fu4-rule-kit.yamlpath.quote */
const QUOTE = 1;

/** @hime5 fu4-rule-kit.yamlpath.place */
export interface Place extends Position {
  readonly kind?: YamlKind;
  readonly within?: Text;
  readonly length?: number;
}

/** @hime5 fu4-rule-kit.yamlpath.line-starts */
const lineStarts = new WeakMap<Source, readonly number[]>();

const offsetOf =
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
  (place: Place): Option.Option<SyntaxNode> =>
    pipe(
      Option.all([Option.fromNullishOr(source.syntax), offsetOf(source)(place)]),
      Option.flatMap(([root, offset]) =>
        Arr.findLast(
          nodesAt(offset)(root),
          (node) => isContainer(node) && node.start === offset && holds(place.kind)(node),
        ),
      ),
    );

const wholeLength =
  (source: Source) =>
  (value: SyntaxNode): Option.Option<number> =>
    pipe(
      Str.slice(value.start, endOf(value))(source.text),
      Option.liftPredicate((text) => !Str.includes(NEWLINE)(text)),
      Option.map(Str.length),
    );

const contentOf = (node: SyntaxNode): readonly [number, number] => {
  if (isQuoted(node)) {
    return [node.start + QUOTE, node.end - QUOTE];
  }
  return [node.start, node.end];
};

const restLength =
  (source: Source, text: Text) =>
  (place: Place): Option.Option<number> =>
    pipe(
      nodeAt(source)(text),
      Option.flatMap((value) => namedWhere((child) => child.start === value.start)(value)),
      Option.map(contentOf),
      Option.filter(([start, end]) => Str.slice(start, end)(source.text) === text.value),
      Option.zipWith(offsetOf(source)(place), ([, end], start) => end - start),
      Option.map((rest) => Num.clamp({ minimum: NOTHING, maximum: rest })(place.length ?? rest)),
    );

export const lengthAt =
  (source: Source) =>
  (place: Place): Option.Option<number> =>
    pipe(
      Option.fromNullishOr(source.yaml),
      Option.flatMap(() =>
        Option.match(Option.fromNullishOr(place.within), {
          onNone: () => Option.flatMap(nodeAt(source)(place), wholeLength(source)),
          onSome: (text) => restLength(source, text)(place),
        }),
      ),
    );

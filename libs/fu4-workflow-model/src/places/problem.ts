import type { Position, Source, SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import { endOf, isQuoted, namedWhere } from "@r_masseater/fu4-rule-kit/yamlpath";
import { Number as Num, Option, String as Str, pipe } from "effect";

import { nodeAt, offsetOf } from "./node-at.ts";
import type { NodePlace } from "./node-at.ts";
import type { Text } from "./text.ts";

/** @hime5 fu4-workflow-model.places.nothing */
const NOTHING = 0;

/** @hime5 fu4-workflow-model.places.newline */
const NEWLINE = "\n";

/** @hime5 fu4-workflow-model.places.quote */
const QUOTE = 1;

/** @hime5 fu4-workflow-model.places.place */
export interface Place extends NodePlace {
  readonly within?: Text;
  readonly length?: number;
}

/** @hime5 fu4-workflow-model.places.problem */
export interface Problem extends Position {
  readonly message: string;
  readonly length?: number;
}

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

const lengthAt =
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

export const problemAt =
  (source: Source) =>
  (at: Place, message: string): Problem => ({
    line: at.line,
    column: at.column,
    message,
    ...optional("length")(lengthAt(source)(at)),
  });

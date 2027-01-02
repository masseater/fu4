import type { Position, Source, SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { isQuoted, namedWhere } from "@r_masseater/fu4-rule-kit/yamlpath";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { nodeAt } from "./node-at.ts";
import type { Text } from "./text.ts";

/** @hime5 fu4-workflow-model.places.visible */
const VISIBLE = /\S/gu;

/** @hime5 fu4-workflow-model.places.starts-visible */
const STARTS_VISIBLE = /^\S/u;

/** @hime5 fu4-workflow-model.places.units */
const UNITS: Readonly<Record<string, RegExp>> = {
  block_scalar: VISIBLE,
  plain_scalar: VISIBLE,
  single_quote_scalar: /''|\S/gu,
  double_quote_scalar: /\\(?:x[\da-f]{2}|u[\da-f]{4}|U[\da-f]{8}|[\s\S])|\S/giu,
};

/** @hime5 fu4-workflow-model.places.escaped-space */
const ESCAPED_SPACE = /^\\[nrtvf_LP\s]/u;

/** @hime5 fu4-workflow-model.places.quote-width */
const QUOTE_WIDTH = 1;

/** @hime5 fu4-workflow-model.places.line-break */
const LINE_BREAK = 1;

/** @hime5 fu4-workflow-model.places.preceding-unit */
const PRECEDING_UNIT = 1;

const contentStart = (scalar: SyntaxNode): number => {
  if (isQuoted(scalar)) {
    return scalar.start + QUOTE_WIDTH;
  }
  if (scalar.type === "block_scalar") {
    return pipe(
      Str.indexOf("\n")(scalar.text),
      Option.match({
        onNone: () => scalar.end,
        onSome: (header) => scalar.start + header + LINE_BREAK,
      }),
    );
  }
  return scalar.start;
};

/** @hime5 fu4-workflow-model.places.unit */
interface Unit {
  readonly text: string;
  readonly index: number;
}

const unitOf = (match: RegExpMatchArray): Option.Option<Unit> => {
  const [text] = match;
  return Option.map(Option.fromNullishOr(match.index), (index) => ({ text, index }));
};

const unitsIn =
  (text: string) =>
  (unit: RegExp): readonly Unit[] =>
    pipe(Arr.fromIterable(Str.matchAll(unit)(text)), Arr.map(unitOf), Arr.getSomes);

const offsetIn =
  (units: readonly Unit[]) =>
  (value: string, offset: number): Option.Option<number> => {
    const before = unitsIn(Str.takeLeft(offset)(value))(VISIBLE).length;
    if (STARTS_VISIBLE.test(Str.slice(offset)(value))) {
      return Option.map(Arr.get(units, before), ({ index }) => index);
    }
    return Option.map(
      Arr.get(units, before - PRECEDING_UNIT),
      ({ index, text }) => index + text.length,
    );
  };

const unitsOf = (scalar: SyntaxNode, content: string): readonly Unit[] =>
  pipe(
    Option.toArray(Rec.get(UNITS, scalar.type)),
    Arr.flatMap(unitsIn(content)),
    Arr.filter(({ text }) => !ESCAPED_SPACE.test(text)),
  );

export const positionIn =
  (source: Source) =>
  (text: Text, offset: number): Position =>
    pipe(
      nodeAt(source)(text),
      Option.flatMap(namedWhere((child) => Rec.has(UNITS, child.type))),
      Option.flatMap((scalar) => {
        const start = contentStart(scalar);
        const units = unitsOf(scalar, Str.slice(start, scalar.end)(source.text));
        return Option.map(offsetIn(units)(text.value, offset), (found) => start + found);
      }),
      Option.match({ onNone: () => text, onSome: source.positionOf }),
    );

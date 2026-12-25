import type { ExprError } from "#/expression/index.ts";
import type { Source } from "#/fu4.ts";
import type { Text } from "#/yaml/index.ts";
import { positionIn } from "#/yamlpath/index.ts";
import type { Place } from "#/yamlpath/index.ts";

/** @hime5 fu4-rules.locate.first */
const FIRST = 1;

/** @hime5 fu4-rules.locate.start */
export interface Start {
  readonly text: Text;
  readonly offset: number;
  readonly column: number;
}

export type Mark = Pick<ExprError, "offset" | "line" | "column" | "length">;

/** @hime5 fu4-rules.locate.locate */
export type Locate = (start: Start) => (mark: Mark) => Place;

export const contentColumn = (text: Text): number => text.column + Number(text.quoted);

export const countedInJob: Locate =
  ({ text, offset, column }) =>
  (mark) => ({
    line: text.line + mark.line - FIRST,
    column: column + mark.column - FIRST,
    length: mark.length + contentColumn(text) + offset - column,
    within: text,
  });

export const exactIn =
  (source: Source): Locate =>
  ({ text, offset }) =>
  (mark) => ({
    ...positionIn(source)(text, offset + mark.offset),
    length: mark.length,
    within: text,
  });

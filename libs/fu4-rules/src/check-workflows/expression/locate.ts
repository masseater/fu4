import type { ExprError } from "#/expression/index.ts";
import type { Source } from "#/fu4.ts";
import type { Text } from "#/yaml/index.ts";
import { positionIn } from "#/yamlpath/index.ts";
import type { Place } from "#/yamlpath/index.ts";

/** @hime5 fu4-rules.locate.start */
export interface Start {
  readonly text: Text;
  readonly offset: number;
}

export type Mark = Pick<ExprError, "offset" | "length">;

/** @hime5 fu4-rules.locate.locate */
export type Locate = (start: Start) => (mark: Mark) => Place;

export const locateIn =
  (source: Source): Locate =>
  ({ text, offset }) =>
  (mark) => ({
    ...positionIn(source)(text, offset + mark.offset),
    length: mark.length,
    within: text,
  });

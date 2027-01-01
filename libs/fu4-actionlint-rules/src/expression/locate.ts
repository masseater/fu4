import type { ExprError } from "@r_masseater/fu4-expression-checker/syntax";
import type { Source } from "@r_masseater/fu4-rule-kit/engine";
import { positionIn } from "@r_masseater/fu4-workflow-model/places";
import type { Text, Place } from "@r_masseater/fu4-workflow-model/places";

/** @hime5 fu4-actionlint-rules.expression.start */
export interface Start {
  readonly text: Text;
  readonly offset: number;
}

export type Mark = Pick<ExprError, "offset" | "length">;

/** @hime5 fu4-actionlint-rules.expression.locate */
export type Locate = (start: Start) => (mark: Mark) => Place;

export const locateIn =
  (source: Source): Locate =>
  ({ text, offset }) =>
  (mark) => ({
    ...positionIn(source)(text, offset + mark.offset),
    length: mark.length,
    within: text,
  });

import {
  expressionSpans,
  replaceExpressions,
} from "@r_masseater/fu4-workflow-model/expression-text";
import { Array as Arr, String as Str } from "effect";

/** @hime5 fu4-actionlint-rules.step-rules.encoder */
const encoder = new TextEncoder();

const masked = (found: string): string => Str.repeat(encoder.encode(found).length)("_");

export const maskExpressions: (script: string) => string = replaceExpressions(masked);

export const unmaskedOffset =
  (script: string) =>
  (offset: number): number =>
    Arr.reduce(expressionSpans(script), offset, (at, { start, end }) => {
      if (start >= at) {
        return at;
      }
      const expression = Str.slice(start, end)(script);
      return at - masked(expression).length + expression.length;
    });

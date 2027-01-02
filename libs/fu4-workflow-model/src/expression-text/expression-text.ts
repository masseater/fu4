import { EXPRESSION_CLOSE, EXPRESSION_OPEN } from "@r_masseater/fu4-rule-kit/expression-fence";
import { Array as Arr, Option, String as Str, pipe } from "effect";

/** @hime5 fu4-workflow-model.expression-text.split-by-one-expression */
const SPLIT_BY_ONE_EXPRESSION = 2;

/** @hime5 fu4-workflow-model.expression-text.start */
const START = 0;

/** @hime5 fu4-workflow-model.expression-text.span */
interface Span {
  readonly start: number;
  readonly end: number;
}

export const containsExpression = (text: string): boolean =>
  Option.match(
    Option.all([Str.indexOf(EXPRESSION_OPEN)(text), Str.indexOf(EXPRESSION_CLOSE)(text)]),
    {
      onNone: () => false,
      onSome: ([open, close]) => open < close,
    },
  );

export const isExpressionAssigned = (text: string): boolean => {
  const trimmed = Str.trim(text);
  return (
    Str.startsWith(EXPRESSION_OPEN)(trimmed) &&
    Str.endsWith(EXPRESSION_CLOSE)(trimmed) &&
    Str.split(EXPRESSION_OPEN)(trimmed).length === SPLIT_BY_ONE_EXPRESSION
  );
};

const spanFrom =
  (text: string) =>
  (from: number): Option.Option<Span> =>
    Option.flatMap(Str.indexOf(EXPRESSION_OPEN, from)(text), (start) =>
      Option.map(Str.indexOf(EXPRESSION_CLOSE, start)(text), (close) => ({
        start,
        end: close + EXPRESSION_CLOSE.length,
      })),
    );

export const expressionSpans = (text: string): readonly Span[] =>
  Arr.unfold(START, (from) =>
    pipe(
      spanFrom(text)(from),
      Option.map((span) => [span, span.end] as const),
    ),
  );

export const replaceExpressions =
  (replace: (expression: string) => string) =>
  (text: string): string => {
    const [rest, pieces] = Arr.mapAccum(
      expressionSpans(text),
      START,
      (from, { start, end }) =>
        [end, Str.slice(from, start)(text) + replace(Str.slice(start, end)(text))] as const,
    );
    return Arr.join([...pieces, Str.slice(rest)(text)], "");
  };

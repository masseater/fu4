import { Array as Arr, Option, String as Str, pipe } from "effect";

/** @hime5 fu4-workflow-model.expression-text.open */
const OPEN = "${{";

/** @hime5 fu4-workflow-model.expression-text.close */
const CLOSE = "}}";

/** @hime5 fu4-workflow-model.expression-text.single */
const SINGLE = 2;

/** @hime5 fu4-workflow-model.expression-text.start */
const START = 0;

/** @hime5 fu4-workflow-model.expression-text.span */
interface Span {
  readonly start: number;
  readonly end: number;
}

export const containsExpression = (text: string): boolean =>
  Option.match(Option.all([Str.indexOf(OPEN)(text), Str.indexOf(CLOSE)(text)]), {
    onNone: () => false,
    onSome: ([open, close]) => open < close,
  });

export const isExpressionAssigned = (text: string): boolean => {
  const trimmed = Str.trim(text);
  return (
    Str.startsWith(OPEN)(trimmed) &&
    Str.endsWith(CLOSE)(trimmed) &&
    Str.split(OPEN)(trimmed).length === SINGLE
  );
};

const spanFrom =
  (text: string) =>
  (from: number): Option.Option<Span> =>
    Option.flatMap(Str.indexOf(OPEN, from)(text), (start) =>
      Option.map(Str.indexOf(CLOSE, start)(text), (close) => ({
        start,
        end: close + CLOSE.length,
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

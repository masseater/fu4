import type { Spanned } from "@r_masseater/fu4-expression-tree/model";
import { parseExpression } from "@r_masseater/fu4-expression-tree/parser";
import { offsetInsideComment, queryPretty } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import type { Document, Route } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

/** @hime5 fu4-zizmor-audits.expressions.open-fence */
const OPEN = "${{";

/** @hime5 fu4-zizmor-audits.expressions.close-fence */
const CLOSE = "}}";

/** @hime5 fu4-zizmor-audits.expressions.string-quote */
const QUOTE = "'";

/** @hime5 fu4-zizmor-audits.expressions.closing-brace */
const BRACE = "}";

/** @hime5 fu4-zizmor-audits.expressions.scan-start */
const START = 0;

/** @hime5 fu4-zizmor-audits.expressions.scan-step */
const NEXT = 1;

/** @hime5 fu4-zizmor-audits.expressions.extracted */
export interface Extracted {
  readonly raw: string;
  readonly fenced: boolean;
}

/** @hime5 fu4-zizmor-audits.expressions.fenced-at */
export interface FencedAt {
  readonly expr: Extracted;
  readonly start: number;
  readonly end: number;
}

export const extracted = (raw: string): Extracted => ({
  raw,
  fenced: Str.startsWith(OPEN)(raw) && Str.endsWith(CLOSE)(raw),
});

export const asBare = (expr: Extracted): string => {
  if (!expr.fenced) {
    return expr.raw;
  }
  return Str.slice(OPEN.length, expr.raw.length - CLOSE.length)(expr.raw);
};

export const parseBare = (raw: string): Option.Option<Spanned> => {
  const bare = asBare(extracted(raw));
  return Result.getSuccess(parseExpression(bare));
};

const charAt =
  (view: string) =>
  (index: number): string =>
    Str.slice(index, index + NEXT)(view);

const closingOf =
  (view: string) =>
  (index: number, inString: boolean): Option.Option<number> => {
    if (index >= view.length) {
      return Option.none();
    }
    const char = charAt(view)(index);
    if (char === QUOTE) {
      return closingOf(view)(index + NEXT, !inString);
    }
    if (!inString && char === BRACE && charAt(view)(index - NEXT) === BRACE) {
      return Option.some(index);
    }
    return closingOf(view)(index + NEXT, inString);
  };

const fencedAt =
  (view: string, offset: number) =>
  (start: number): Option.Option<FencedAt> =>
    pipe(
      closingOf(view)(start, false),
      Option.map((end) => ({
        expr: { raw: Str.slice(start, end + NEXT)(view), fenced: true },
        start: start + offset,
        end: end + offset + NEXT,
      })),
    );

export const extractFenced =
  (text: string) =>
  (offset: number): Option.Option<FencedAt> => {
    const view = Str.slice(offset)(text);
    return pipe(view, Str.indexOf(OPEN), Option.flatMap(fencedAt(view, offset)));
  };

const shifted =
  (bias: number) =>
  (fenced: FencedAt): FencedAt => ({
    expr: fenced.expr,
    start: fenced.start + bias,
    end: fenced.end + bias,
  });

export const extractAllFenced = (text: string): readonly FencedAt[] =>
  Option.match(extractFenced(text)(START), {
    onNone: () => [],
    onSome: (first) => {
      if (first.end >= text.length) {
        return [first];
      }
      return [
        first,
        ...pipe(extractAllFenced(Str.slice(first.end)(text)), Arr.map(shifted(first.end))),
      ];
    },
  });

/** @hime5 fu4-zizmor-audits.expressions.feature */
interface Feature {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

const fencedInFeature =
  (document: Document, feature: Feature) =>
  (offset: number): readonly FencedAt[] =>
    Option.match(extractFenced(feature.text)(offset), {
      onNone: () => [],
      onSome: (next) => {
        const found = shifted(feature.start)(next);
        if (offsetInsideComment(document)(found.start)) {
          return fencedInFeature(document, feature)(next.start + NEXT);
        }
        if (found.end >= feature.end) {
          return [found];
        }
        return [found, ...fencedInFeature(document, feature)(next.end)];
      },
    });

export const fencedInRoute =
  (document: Document) =>
  (route: Route): readonly FencedAt[] =>
    fencedInFeature(document, Result.getOrThrow(queryPretty(document)(route)))(START);

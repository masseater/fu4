import { quote } from "@r_masseater/fu4-rule-kit/text";
import { atoi } from "@r_masseater/fu4-workflow-model/go-numbers";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import type { Bounds } from "./bounds.ts";

/** @hime5 fu4-actionlint-rules.cron.field */
export interface Field {
  readonly values: readonly number[];
  readonly star: boolean;
}

/** @hime5 fu4-actionlint-rules.cron.span */
interface Span {
  readonly start: number;
  readonly end: number;
  readonly star: boolean;
  readonly step: number;
}

/** @hime5 fu4-actionlint-rules.cron.names-from-one */
const NAMES_FROM_ONE = 1;

/** @hime5 fu4-actionlint-rules.cron.range-end */
const RANGE_END = 1;

/** @hime5 fu4-actionlint-rules.cron.every-value */
const EVERY_VALUE = 1;

/** @hime5 fu4-actionlint-rules.cron.lone-bound */
const LONE_BOUND = 1;

/** @hime5 fu4-actionlint-rules.cron.step-part */
const STEP_PART = 1;

/** @hime5 fu4-actionlint-rules.cron.most-parts */
const MOST_PARTS = 2;

/** @hime5 fu4-actionlint-rules.cron.lowest-number */
const LOWEST_NUMBER = 0;

/** @hime5 fu4-actionlint-rules.cron.range-start */
const RANGE_START = 0;

/** @hime5 fu4-actionlint-rules.cron.range-part */
const RANGE_PART = 0;

/** @hime5 fu4-actionlint-rules.cron.no-step */
const NO_STEP = 0;

/** @hime5 fu4-actionlint-rules.cron.uint32-max */
const UINT32_MAX = 4_294_967_295;

/** @hime5 fu4-actionlint-rules.cron.wildcards */
const WILDCARDS: readonly string[] = ["*", "?"];

const parseNumber = (expr: string): Result.Result<number, string> => {
  const parsed = atoi(expr);
  if (typeof parsed === "string") {
    return Result.fail(
      `failed to parse int from ${expr}: strconv.Atoi: parsing ${quote(expr)}: ${parsed}`,
    );
  }
  if (parsed < LOWEST_NUMBER) {
    return Result.fail(`negative number (${String(parsed)}) not allowed: ${expr}`);
  }
  if (parsed > UINT32_MAX) {
    return Result.fail(`end of range (${String(parsed)}) above maximum: ${expr}`);
  }
  return Result.succeed(parsed);
};

const parseIntOrName =
  (bounds: Bounds) =>
  (expr: string): Result.Result<number, string> =>
    pipe(
      bounds.names,
      Arr.findFirstIndex((name) => name === Str.toLowerCase(expr)),
      Option.match({
        onNone: () => parseNumber(expr),
        onSome: (index) => Result.succeed(index + Number(bounds.min === NAMES_FROM_ONE)),
      }),
    );

const atMostPair = (
  parts: readonly string[],
  expr: string,
  noun: string,
): Result.Result<readonly string[], string> => {
  if (parts.length > MOST_PARTS) {
    return Result.fail(`too many ${noun}: ${expr}`);
  }
  return Result.succeed(parts);
};

const explicitSpan =
  (expr: string, bounds: Bounds) =>
  (parts: readonly string[]): Result.Result<Span, string> =>
    Result.flatMap(atMostPair(parts, expr, "hyphens"), (pair) => {
      const parse = parseIntOrName(bounds);
      const head = Arr.getUnsafe(pair, RANGE_START);
      const tail = Option.getOrElse(Arr.get(pair, RANGE_END), () => head);
      return Result.flatMap(parse(head), (start) =>
        Result.map(parse(tail), (end) => ({ start, end, star: false, step: EVERY_VALUE })),
      );
    });

const spanOf =
  (expr: string, bounds: Bounds) =>
  (parts: readonly string[]): Result.Result<Span, string> => {
    if (Arr.contains(WILDCARDS, Arr.getUnsafe(parts, RANGE_START))) {
      return Result.succeed({ start: bounds.min, end: bounds.max, star: true, step: EVERY_VALUE });
    }
    return explicitSpan(expr, bounds)(parts);
  };

const endOf = (span: Span, bounds: Bounds, single: boolean): number => {
  if (single) {
    return bounds.max;
  }
  return span.end;
};

const withStep =
  (bounds: Bounds, single: boolean) =>
  (span: Span) =>
  (text: string): Result.Result<Span, string> =>
    Result.map(parseNumber(text), (step) => ({
      start: span.start,
      end: endOf(span, bounds, single),
      star: span.star && step <= EVERY_VALUE,
      step,
    }));

const steppedSpan = (expr: string, bounds: Bounds): Result.Result<Span, string> =>
  Result.flatMap(atMostPair(Str.split("/")(expr), expr, "slashes"), (steps) => {
    const ranges = Str.split("-")(Arr.getUnsafe(steps, RANGE_PART));
    const step = withStep(bounds, ranges.length === LONE_BOUND);
    return Result.flatMap(spanOf(expr, bounds)(ranges), (span) =>
      Option.match(Arr.get(steps, STEP_PART), {
        onNone: () => Result.succeed(span),
        onSome: step(span),
      }),
    );
  });

const validated =
  (expr: string, bounds: Bounds) =>
  (span: Span): Result.Result<Span, string> => {
    if (span.start < bounds.min) {
      return Result.fail(
        `beginning of range (${String(span.start)}) below minimum (${String(bounds.min)}): ${expr}`,
      );
    }
    if (span.end > bounds.max) {
      return Result.fail(
        `end of range (${String(span.end)}) above maximum (${String(bounds.max)}): ${expr}`,
      );
    }
    if (span.start > span.end) {
      return Result.fail(
        `beginning of range (${String(span.start)}) beyond end of range (${String(span.end)}): ${expr}`,
      );
    }
    if (span.step === NO_STEP) {
      return Result.fail(`step of range should be a positive number: ${expr}`);
    }
    return Result.succeed(span);
  };

const valuesOf = (span: Span): readonly number[] => {
  const values: number[] = [];
  for (let value = span.start; value <= span.end; value += span.step) {
    values.push(value);
  }
  return values;
};

const merge = (left: Field, right: Field): Field => ({
  values: Arr.union(left.values, right.values),
  star: left.star || right.star,
});

export const fieldOf =
  (bounds: Bounds) =>
  (text: string): Result.Result<Field, string> => {
    let out: Field = { values: [], star: false };
    for (const expr of pipe(Str.split(",")(text), Arr.filter(Str.isNonEmpty))) {
      const span = Result.flatMap(steppedSpan(expr, bounds), validated(expr, bounds));
      if (Result.isFailure(span)) {
        return Result.fail(span.failure);
      }
      out = merge(out, { values: valuesOf(span.success), star: span.success.star });
    }
    return Result.succeed(out);
  };

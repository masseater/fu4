import { Array as Arr, Number as Num, Option, Record as Rec, String as Str, pipe } from "effect";

import type { Evaluation, FunctionName } from "#/nodes/index.ts";

import {
  booleanOf,
  display,
  fromJson,
  isPrimitive,
  semaEquals,
  stringOf,
  toJson,
  upperSpecial,
} from "./evaluation.ts";
import { formatTemplate } from "./format.ts";

/** @hime5 fu4-expression-tree.evaluation.no-args */
const NO_ARGS = 0;

/** @hime5 fu4-expression-tree.evaluation.one-arg */
const ONE_ARG = 1;

/** @hime5 fu4-expression-tree.evaluation.text-and-search */
const TEXT_AND_SEARCH = 2;

/** @hime5 fu4-expression-tree.evaluation.with-separator */
const WITH_SEPARATOR = 2;

/** @hime5 fu4-expression-tree.evaluation.predicate-and-result */
const PREDICATE_AND_RESULT = 2;

/** @hime5 fu4-expression-tree.evaluation.case-minimum */
const CASE_MINIMUM = 3;

/** @hime5 fu4-expression-tree.evaluation.case-odd-remainder */
const ODD = 1;

/** @hime5 fu4-expression-tree.evaluation.case-default-arm */
const DEFAULT_ARM = 1;

/** @hime5 fu4-expression-tree.evaluation.arity */
const ARITY: Readonly<Record<FunctionName, (count: number) => boolean>> = {
  contains: (count) => count === TEXT_AND_SEARCH,
  startswith: (count) => count === TEXT_AND_SEARCH,
  endswith: (count) => count === TEXT_AND_SEARCH,
  tojson: (count) => count === ONE_ARG,
  fromjson: (count) => count === ONE_ARG,
  join: (count) => Num.between(count, { minimum: ONE_ARG, maximum: WITH_SEPARATOR }),
  hashfiles: (count) => count >= ONE_ARG,
  case: (count) => count >= CASE_MINIMUM && count % PREDICATE_AND_RESULT === ODD,
  success: (count) => count === NO_ARGS,
  always: (count) => count === NO_ARGS,
  cancelled: (count) => count === NO_ARGS,
  failure: (count) => count === NO_ARGS,
  format: () => true,
};

export const functionOf = (name: string): Option.Option<FunctionName> =>
  Arr.findFirst(Rec.keys(ARITY), (each) => each === Str.toLowerCase(name));

export const checkArity =
  (func: FunctionName) =>
  (count: number): Option.Option<string> =>
    Option.liftPredicate(func, (each) => !ARITY[each](count));

const format = (args: readonly Evaluation[]): Option.Option<Evaluation> =>
  Option.map(formatTemplate(args), stringOf);

const pairOf = (args: readonly Evaluation[]): Option.Option<readonly [Evaluation, Evaluation]> => {
  const [first, second] = args;
  return Option.all([Option.fromNullishOr(first), Option.fromNullishOr(second)]);
};

const upperDisplay = (value: Evaluation): string => Str.toUpperCase(display(value));

const contains = (args: readonly Evaluation[]): Option.Option<Evaluation> =>
  Option.flatMap(pairOf(args), ([search, item]) => {
    if (search.type === "array") {
      const found = pipe(
        search.items,
        Arr.some((each) => semaEquals(each)(item)),
      );
      return Option.some(booleanOf(found));
    }
    if (search.type === "object") {
      return Option.none();
    }
    const matched = pipe(upperDisplay(search), Str.includes(upperDisplay(item)));
    return Option.some(booleanOf(matched));
  });

const affix =
  (test: (needle: string) => (haystack: string) => boolean) =>
  (args: readonly Evaluation[]): Option.Option<Evaluation> =>
    Option.map(pairOf(args), ([haystack, needle]) => {
      if (!isPrimitive(haystack) || !isPrimitive(needle)) {
        return booleanOf(false);
      }
      const matched = test(upperSpecial(display(needle)))(upperSpecial(display(haystack)));
      return booleanOf(matched);
    });

const join = (args: readonly Evaluation[]): Option.Option<Evaluation> =>
  Option.map(Arr.head(args), (value) => {
    const [, second] = args;
    const separator = Option.match(Option.fromNullishOr(second), {
      onNone: () => ",",
      onSome: display,
    });
    if (value.type === "array") {
      return pipe(value.items, Arr.map(display), Arr.join(separator), stringOf);
    }
    if (value.type === "object") {
      return stringOf("");
    }
    return stringOf(display(value));
  });

const caseOf = (args: readonly Evaluation[]): Option.Option<Evaluation> => {
  for (const [predicate, value] of Arr.chunksOf(
    Arr.dropRight(args, DEFAULT_ARM),
    PREDICATE_AND_RESULT,
  )) {
    if (predicate.type !== "boolean") {
      return Option.none();
    }
    if (predicate.value) {
      return Option.fromNullishOr(value);
    }
  }
  return Arr.last(args);
};

/** @hime5 fu4-expression-tree.evaluation.evaluators */
const FUNCTIONS: Partial<
  Readonly<Record<FunctionName, (args: readonly Evaluation[]) => Option.Option<Evaluation>>>
> = {
  format,
  contains,
  startswith: affix(Str.startsWith),
  endswith: affix(Str.endsWith),
  tojson: (args) => pipe(Arr.head(args), Option.flatMap(toJson), Option.map(stringOf)),
  fromjson: (args) =>
    pipe(
      Arr.head(args),
      Option.map(display),
      Option.filter((text) => !Str.isEmpty(Str.trim(text))),
      Option.flatMap(fromJson),
    ),
  join,
  case: caseOf,
};

export const evaluateCall =
  (func: FunctionName) =>
  (args: readonly Evaluation[]): Option.Option<Evaluation> =>
    pipe(
      Option.fromNullishOr(FUNCTIONS[func]),
      Option.flatMap((evaluate) => evaluate(args)),
    );

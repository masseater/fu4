import { Array as Arr, Option, String as Str, pipe } from "effect";

import { BACKSLASH, MARK_WIDTH, SLASH, START } from "./marks.ts";

/** @hime5 fu4-upstream-cases.actionlint-output.closing-regex */
const CLOSING_REGEX = `${BACKSLASH}]/`;

/** @hime5 fu4-upstream-cases.actionlint-output.trailing-backslashes */
const TRAILING_BACKSLASHES = /\\+$/u;

const labelled = (line: string): string => {
  if (Str.includes(' label "')(line)) {
    return "runner-label";
  }
  return "expression";
};

const bracketed = (body: string): Option.Option<string> =>
  pipe(
    Str.lastIndexOf("[")(body),
    Option.map((open) => Str.replace(TRAILING_BACKSLASHES, "")(Str.slice(open + MARK_WIDTH)(body))),
    Option.filter(Str.isNonEmpty),
  );

const kindOf = (line: string): Option.Option<string> => {
  if (Str.endsWith(CLOSING_REGEX)(line)) {
    return bracketed(Str.slice(START, -CLOSING_REGEX.length)(line));
  }
  if (Str.startsWith(SLASH)(line)) {
    return Option.some(labelled(line));
  }
  if (Str.endsWith("]")(line)) {
    return bracketed(Str.slice(START, -MARK_WIDTH)(line));
  }
  return Option.none();
};

const stripOpenParen = (kind: string): string => {
  if (Str.startsWith("(")(kind)) {
    return Str.slice(MARK_WIDTH)(kind);
  }
  return kind;
};

const stripParens = (kind: string): string => {
  const withoutOpen = stripOpenParen(kind);
  if (Str.endsWith(")")(withoutOpen)) {
    return Str.slice(START, -MARK_WIDTH)(withoutOpen);
  }
  return withoutOpen;
};

const names =
  (rules: readonly string[]) =>
  (kind: string): boolean =>
    pipe(
      stripParens(kind),
      Str.split("|"),
      Arr.some((each) => Arr.contains(rules, each)),
    );

/** @internal */
export const isFrom =
  (rules: readonly string[]) =>
  (line: string): boolean =>
    Option.exists(kindOf(line), names(rules));

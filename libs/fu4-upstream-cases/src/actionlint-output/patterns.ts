import { Array as Arr, Option, String as Str, pipe } from "effect";

import { BACKSLASH, MARK_WIDTH, SLASH } from "./marks.ts";

/** @hime5 fu4-upstream-cases.actionlint-output.neighbor */
const NEIGHBOR = 1;

/** @hime5 fu4-upstream-cases.actionlint-output.digit */
const DIGIT = /\d/u;

/** @hime5 fu4-upstream-cases.actionlint-output.repeat-end */
const REPEAT_END = /[\d,]/u;

/** @hime5 fu4-upstream-cases.actionlint-output.flags */
const FLAGS = ["u", ""];

const isRepetition = (char: string, previous: string, next: string): boolean =>
  (char === "{" && DIGIT.test(next)) || (char === "}" && REPEAT_END.test(previous));

const escapeAt =
  (chars: readonly string[]) =>
  (char: string, index: number): string => {
    const previous = pipe(
      Arr.get(chars, index - NEIGHBOR),
      Option.getOrElse(() => ""),
    );
    const next = pipe(
      Arr.get(chars, index + NEIGHBOR),
      Option.getOrElse(() => ""),
    );
    const brace = char === "{" || char === "}";
    if (brace && previous !== BACKSLASH && !isRepetition(char, previous, next)) {
      return `${BACKSLASH}${char}`;
    }
    return char;
  };

const goLiteralBraces = (source: string): string => {
  const chars = Str.split("")(source);
  return pipe(chars, Arr.map(escapeAt(chars)), Arr.join(""));
};

const attempt = Option.liftThrowable(
  (source: string, flags: string): RegExp => new RegExp(source, flags),
);

const compile = (source: string): Option.Option<RegExp> =>
  pipe(
    [source, goLiteralBraces(source)],
    Arr.flatMap((candidate) =>
      pipe(
        FLAGS,
        Arr.map((flags) => attempt(candidate, flags)),
      ),
    ),
    Arr.getSomes,
    Arr.head,
  );

const isPattern = (want: string): boolean =>
  want.length > MARK_WIDTH && Str.startsWith(SLASH)(want) && Str.endsWith(SLASH)(want);

const matches =
  (have: string) =>
  (want: string): boolean => {
    if (isPattern(want)) {
      return pipe(
        compile(Str.slice(MARK_WIDTH, -MARK_WIDTH)(want)),
        Option.exists((pattern) => pattern.test(have)),
      );
    }
    return want === have;
  };

export const sameLines =
  (have: readonly string[]) =>
  (want: readonly string[]): boolean =>
    want.length === have.length &&
    pipe(
      Arr.zip(want, have),
      Arr.every(([expected, actual]) => matches(actual)(expected)),
    );

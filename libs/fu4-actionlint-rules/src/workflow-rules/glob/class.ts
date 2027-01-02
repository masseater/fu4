import { quoteChar } from "@r_masseater/fu4-rule-kit/text";
import { Option, String as Str, pipe } from "effect";

import { unexpected } from "./messages.ts";
import { isChar } from "./scanner.ts";
import type { Glob } from "./scanner.ts";

/** @hime5 fu4-actionlint-rules.glob.lone-character */
const LONE_CHARACTER = 1;

/** @hime5 fu4-actionlint-rules.glob.range-weight */
const RANGE = 2;

/** @hime5 fu4-actionlint-rules.glob.no-members */
const NO_MEMBERS = 0;

/** @hime5 fu4-actionlint-rules.glob.code-point-start */
const CODE_POINT_START = 0;

/** @hime5 fu4-actionlint-rules.glob.range-place */
const RANGE_PLACE = "character range in []";

/** @hime5 fu4-actionlint-rules.glob.class-end */
export type ClassEnd = Option.Option<Option.Option<string>>;

const codeOf = (char: string): number =>
  Option.getOrElse(Str.codePointAt(CODE_POINT_START)(char), () => CODE_POINT_START);

const reversed = (glob: Glob, start: string, end: Option.Option<string>): Option.Option<string> => {
  const larger = pipe(
    end,
    Option.filter((each) => codeOf(start) > codeOf(each)),
  );
  for (const found of Option.toArray(larger)) {
    unexpected(glob)(
      end,
      RANGE_PLACE,
      `start of range ${quoteChar(start)} (${String(codeOf(start))}) is larger than end of range ${quoteChar(found)} (${String(codeOf(found))})`,
    );
  }
  return end;
};

const rangeEnd = (glob: Glob, start: string): Option.Option<string> => {
  glob.next();
  if (isChar(glob.peek(), "]")) {
    const char = glob.next();
    unexpected(glob)(char, RANGE_PLACE, "end of range is missing");
    return char;
  }
  if (Option.isNone(glob.peek())) {
    return Option.none();
  }
  return reversed(glob, start, glob.next());
};

/** @hime5 fu4-actionlint-rules.glob.member */
interface Member {
  readonly last: Option.Option<string>;
  readonly count: number;
  readonly done: boolean;
}

const member = (glob: Glob): Option.Option<Member> => {
  const char = glob.next();
  if (Option.isNone(char)) {
    unexpected(glob)(Option.none(), "end of character match []", "missing ]");
    return Option.none();
  }
  if (char.value === "]") {
    return Option.some({ last: char, count: NO_MEMBERS, done: true });
  }
  if (!isChar(glob.peek(), "-")) {
    return Option.some({ last: char, count: LONE_CHARACTER, done: false });
  }
  const last = rangeEnd(glob, char.value);
  return Option.some({ last, count: RANGE, done: isChar(last, "]") });
};

const members = (glob: Glob): ClassEnd => {
  let count = NO_MEMBERS;
  for (;;) {
    const found = member(glob);
    if (Option.isNone(found)) {
      return Option.none();
    }
    count += found.value.count;
    if (found.value.done) {
      if (count === LONE_CHARACTER) {
        unexpected(glob)(
          found.value.last,
          "character match []",
          "character match with single character is useless. simply use x instead of [x]",
        );
      }
      return Option.some(found.value.last);
    }
  }
};

export const validateClass = (glob: Glob): ClassEnd => {
  if (isChar(glob.peek(), "]")) {
    const char = glob.next();
    unexpected(glob)(char, "content of character match []", "character match must not be empty");
    return Option.some(char);
  }
  return members(glob);
};

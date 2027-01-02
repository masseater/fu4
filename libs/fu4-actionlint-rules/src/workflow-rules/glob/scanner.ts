import { codePoints, quote, quoteChar } from "@r_masseater/fu4-rule-kit/text";
import { Option } from "effect";

/** @hime5 fu4-actionlint-rules.glob.invalid-glob */
export interface InvalidGlob {
  readonly message: string;
  readonly column: number;
}

/** @hime5 fu4-actionlint-rules.glob.glob */
export interface Glob {
  readonly isRef: boolean;
  readonly peek: () => Option.Option<string>;
  readonly next: () => Option.Option<string>;
  readonly fail: (message: string) => void;
  readonly prec: () => boolean;
  readonly setPrec: (value: boolean) => void;
  readonly errors: () => readonly InvalidGlob[];
}

/** @hime5 fu4-actionlint-rules.glob.first-line */
const FIRST_LINE = 1;

/** @hime5 fu4-actionlint-rules.glob.scanner-start */
const START = 0;

/** @hime5 fu4-actionlint-rules.glob.line-break */
const LINE_BREAK = 1;

/** @hime5 fu4-actionlint-rules.glob.character-width */
const CHARACTER_WIDTH = 1;

/** @hime5 fu4-actionlint-rules.glob.newline */
const NEWLINE = "\n";

/** @hime5 fu4-actionlint-rules.glob.nul */
const NUL = "\0";

/** @hime5 fu4-actionlint-rules.glob.replacement */
const REPLACEMENT = "�";

/** @hime5 fu4-actionlint-rules.glob.printed-length */
const PRINTED_LENGTH = 3;

export const isPrint = (char: string): boolean =>
  char === "\\" || char === "'" || codePoints(quoteChar(char)).length === PRINTED_LENGTH;

export const describeChar = (char: Option.Option<string>): string =>
  char.pipe(
    Option.getOrElse(() => REPLACEMENT),
    quoteChar,
  );

/** @hime5 fu4-actionlint-rules.glob.place */
interface Place {
  readonly at: number;
  readonly line: number;
  readonly column: number;
  readonly width: number;
}

/** @hime5 fu4-actionlint-rules.glob.glob-input */
export interface GlobInput {
  readonly pattern: string;
  readonly isRef: boolean;
}

/** @hime5 fu4-actionlint-rules.glob.origin */
const ORIGIN: Place = { at: START, line: FIRST_LINE, column: START, width: CHARACTER_WIDTH };

const after = (place: Place, char: string): Place => {
  if (char === NEWLINE) {
    return { ...ORIGIN, at: place.at + CHARACTER_WIDTH, line: place.line + LINE_BREAK };
  }
  return {
    ...place,
    at: place.at + CHARACTER_WIDTH,
    column: place.column + place.width,
    width: char.length,
  };
};

const columnOf = (place: Place): number => {
  if (place.line > FIRST_LINE) {
    return START;
  }
  return place.column;
};

export const isChar = (char: Option.Option<string>, expected: string): boolean =>
  Option.exists(char, (found) => found === expected);

export const globOf = ({ pattern, isRef }: GlobInput): Glob => {
  const chars = codePoints(pattern);
  const errors: InvalidGlob[] = [];
  let place = ORIGIN;
  let prec = false;
  const fail = (message: string): void => {
    errors.push({ message, column: columnOf(place) });
  };
  const peek = (): Option.Option<string> => Option.fromNullishOr(chars[place.at]);
  return {
    isRef,
    peek,
    next: (): Option.Option<string> => {
      const char = peek();
      for (const found of Option.toArray(char)) {
        place = after(place, found);
        if (found === NUL) {
          fail(`error while scanning glob pattern ${quote(pattern)}: invalid character NUL`);
        }
      }
      return char;
    },
    fail,
    prec: () => prec,
    setPrec: (value): void => {
      prec = value;
    },
    errors: () => errors,
  };
};

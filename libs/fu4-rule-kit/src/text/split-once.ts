import { Option, String as Str, pipe } from "effect";

/** @hime5 fu4-rule-kit.text.start */
const START = 0;

const splitAt =
  (text: string, separator: string) =>
  (index: number): readonly [string, string] => [
    Str.slice(START, index)(text),
    Str.slice(index + separator.length)(text),
  ];

export const splitOnce = (
  text: string,
  separator: string,
): Option.Option<readonly [string, string]> =>
  pipe(text, Str.indexOf(separator), Option.map(splitAt(text, separator)));

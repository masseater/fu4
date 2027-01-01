import { Array as Arr, Option, String as Str, pipe } from "effect";

/** @hime5 fu4-actionlint-rules.deprecated-commands.pattern */
const DEPRECATED =
  /::(?:(?<named>save-state|set-output|set-env)[\t\n\f\r ]+name=[a-zA-Z][a-zA-Z_-]*|(?<path>add-path))::[^\t\n\f\r ]+/gu;

/** @hime5 fu4-actionlint-rules.deprecated-commands.found */
interface Found {
  readonly command: string;
  readonly offset: number;
}

const foundOf = ({ index, groups }: RegExpMatchArray): Option.Option<Found> =>
  Option.all({
    command: pipe(
      Option.fromNullishOr(groups),
      Option.flatMap(({ named, path }) => Option.fromNullishOr(named ?? path)),
    ),
    offset: Option.fromNullishOr(index),
  });

export const deprecatedCommandsIn = (text: string): readonly Found[] =>
  pipe(text, Str.matchAll(DEPRECATED), Arr.fromIterable, Arr.map(foundOf), Arr.getSomes);

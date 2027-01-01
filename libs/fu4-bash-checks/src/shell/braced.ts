import { SCRIPT_LANGUAGE } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext, Source } from "@r_masseater/fu4-rule-kit/engine";
import { descendantsOfType } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, identity, pipe } from "effect";

import { BASH_NODE } from "#/nodes/index.ts";

/** @hime5 fu4-bash-checks.shell.script */
export interface Script extends Pick<Source, "syntax" | "text"> {
  readonly originOf: (offset: number) => number;
}

/** @hime5 fu4-bash-checks.shell.expanded-name */
const NAME = /^(?:[A-Za-z_]\w*|\d)/u;

/** @hime5 fu4-bash-checks.shell.brace-length */
const BRACE = 1;

/** @hime5 fu4-bash-checks.shell.name-braces */
interface Braces {
  readonly open: number;
  readonly close: number;
}

const splitNames = ({ syntax, text }: Source): readonly Braces[] =>
  pipe(
    Option.fromNullishOr(syntax),
    Option.match({ onNone: () => [], onSome: descendantsOfType(BASH_NODE.concatenation) }),
    Arr.map((word) => Arr.last(word.children)),
    Arr.getSomes,
    Arr.filter(({ type }) => type === "$"),
    Arr.map(({ end }) =>
      pipe(
        Str.match(NAME)(Str.slice(end)(text)),
        Option.map(([name]): Braces => ({ open: end, close: end + name.length })),
      ),
    ),
    Arr.getSomes,
  );

const withBraces = (text: string, names: readonly Braces[]): string =>
  Arr.reduceRight(names, text, (current, { open, close }) =>
    Arr.join(
      [
        Str.takeLeft(open)(current),
        "{",
        Str.slice(open, close)(current),
        "}",
        Str.slice(close)(current),
      ],
      "",
    ),
  );

const beforeBraces =
  (names: readonly Braces[]) =>
  (offset: number): number =>
    Arr.reduce(
      pipe(
        names,
        Arr.flatMap(({ open, close }) => [open, close]),
      ),
      offset,
      (current, brace) => {
        if (current > brace) {
          return current - BRACE;
        }
        return current;
      },
    );

export const readScript =
  (parseScript: RuleContext["parseScript"]) =>
  (text: string): Script => {
    const source = parseScript(SCRIPT_LANGUAGE.bash, text);
    const names = splitNames(source);
    if (Arr.isReadonlyArrayEmpty(names)) {
      return { syntax: source.syntax, text, originOf: identity };
    }
    const braced = readScript(parseScript)(withBraces(text, names));
    return { ...braced, originOf: (offset) => beforeBraces(names)(braced.originOf(offset)) };
  };

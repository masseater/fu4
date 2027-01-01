import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { groupOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { argumentsOf } from "./command-name.ts";
import type { Write } from "./write.ts";

/** @hime5 fu4-bash-checks.nodes.let-name */
const NAME =
  /(?<before>(?:(?:\+\+|--)\s*)?(?<![\w$])(?<name>[A-Za-z_]\w*)\s*)(?<operator>\+\+|--|(?:<<|>>|[-+*/%&^|])?=(?!=))?/gu;

/** @hime5 fu4-bash-checks.nodes.let-updated-before */
const UPDATED_BEFORE = /^[-+]/u;

/** @hime5 fu4-bash-checks.nodes.named */
interface Named extends Write {
  readonly written: boolean;
}

const namedIn =
  (argument: SyntaxNode) =>
  (match: RegExpMatchArray): Option.Option<Named> =>
    pipe(
      Option.all({
        name: groupOf("name")(match),
        before: groupOf("before")(match),
        index: Option.fromNullishOr(match.index),
      }),
      Option.map(({ name, before, index }) => {
        const operator = groupOf("operator")(match);
        return {
          name,
          start: argument.start + index + before.length,
          integer: true,
          reads: !Option.contains(operator, "="),
          written: Option.isSome(operator) || UPDATED_BEFORE.test(before),
        };
      }),
    );

const namesOf = (command: SyntaxNode): readonly Named[] =>
  pipe(
    argumentsOf(command),
    Arr.flatMap((argument) =>
      pipe(
        Arr.fromIterable(Str.matchAll(NAME)(argument.text)),
        Arr.map(namedIn(argument)),
        Arr.getSomes,
      ),
    ),
  );

export const letWrites = (command: SyntaxNode): readonly Write[] =>
  Arr.filter(namesOf(command), ({ written }) => written);

export const letReads = (command: SyntaxNode): readonly string[] =>
  pipe(
    namesOf(command),
    Arr.filter(({ reads }) => reads),
    Arr.map(({ name }) => name),
  );

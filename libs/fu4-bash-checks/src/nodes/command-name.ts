import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf, fieldsOf } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { BASH_NODE } from "./bash-node.ts";

/** @hime5 fu4-bash-checks.nodes.word-escape */
const WORD_ESCAPE = /\\(?<char>.)/gsu;

/** @hime5 fu4-bash-checks.nodes.string-escape */
const STRING_ESCAPE = /\\(?<char>[$`"\\\n])/gu;

/** @hime5 fu4-bash-checks.nodes.quote-length */
const QUOTE = 1;

/** @hime5 fu4-bash-checks.nodes.ansi-quote-length */
const ANSI_QUOTE = 2;

/** @hime5 fu4-bash-checks.nodes.subcommand */
const SUBCOMMAND = 1;

/** @hime5 fu4-bash-checks.nodes.exec-options-with-value */
const EXEC_OPTIONS_WITH_VALUE = new Set(["-a"]);

const literalPart = (node: SyntaxNode): Option.Option<string> => {
  switch (node.type) {
    case BASH_NODE.word:
    case BASH_NODE.number: {
      return Option.some(Str.replaceAll(WORD_ESCAPE, "$<char>")(node.text));
    }
    case BASH_NODE.rawString: {
      return Option.some(Str.slice(QUOTE, -QUOTE)(node.text));
    }
    case BASH_NODE.ansiCString: {
      return Option.liftPredicate(
        Str.slice(ANSI_QUOTE, -QUOTE)(node.text),
        (text) => !Str.includes("\\")(text),
      );
    }
    case BASH_NODE.stringContent: {
      return Option.some(Str.replaceAll(STRING_ESCAPE, "$<char>")(node.text));
    }
    case BASH_NODE.string:
    case BASH_NODE.concatenation: {
      const parts = pipe(node.namedChildren, Arr.map(literalPart));
      return pipe(Option.all(parts), Option.map(Arr.join("")));
    }
    default: {
      return Option.none();
    }
  }
};

export const literalOf = (node: SyntaxNode): Option.Option<string> => {
  if (node.type === BASH_NODE.commandName) {
    return pipe(Arr.head(node.namedChildren), Option.flatMap(literalPart));
  }
  return literalPart(node);
};

const isFlag = (text: string): boolean => Str.startsWith("-")(text);

const execTarget = (args: readonly SyntaxNode[]): Option.Option<SyntaxNode> => {
  let skip = false;
  for (const arg of args) {
    const { text } = arg;
    if (skip) {
      skip = false;
    } else if (EXEC_OPTIONS_WITH_VALUE.has(text)) {
      skip = true;
    } else if (!isFlag(text)) {
      return Option.some(arg);
    }
  }
  return Option.none();
};

const firstTarget = (args: readonly SyntaxNode[]): Option.Option<SyntaxNode> =>
  pipe(
    Arr.head(args),
    Option.filter((arg) => !isFlag(arg.text)),
  );

/** @hime5 fu4-bash-checks.nodes.wrappers */
const WRAPPERS: Readonly<
  Record<string, (args: readonly SyntaxNode[]) => Option.Option<SyntaxNode>>
> = {
  busybox: firstTarget,
  builtin: firstTarget,
  command: firstTarget,
  run: firstTarget,
  exec: execTarget,
};

const effectiveName = (name: string, args: readonly SyntaxNode[]): Option.Option<SyntaxNode> =>
  pipe(
    Rec.get(WRAPPERS, name),
    Option.flatMap((target) => target(args)),
  );

/** @hime5 fu4-bash-checks.nodes.command-target */
interface CommandTarget {
  readonly name: SyntaxNode;
  readonly text: Option.Option<string>;
  readonly wrapped: Option.Option<SyntaxNode>;
}

const targetOf = (node: SyntaxNode): Option.Option<CommandTarget> =>
  pipe(
    fieldOf("name")(node),
    Option.map((name) => {
      const text = literalOf(name);
      return {
        name,
        text,
        wrapped: pipe(
          text,
          Option.flatMap((word) => effectiveName(word, fieldsOf("argument")(node))),
        ),
      };
    }),
  );

export const effectiveWordOf = (node: SyntaxNode): Option.Option<SyntaxNode> =>
  pipe(
    targetOf(node),
    Option.flatMap(({ name, wrapped }) =>
      Option.orElse(wrapped, () => Arr.head(name.namedChildren)),
    ),
  );

export const wordNodesOf = (command: SyntaxNode): readonly SyntaxNode[] => [
  ...Option.toArray(fieldOf("name")(command)),
  ...fieldsOf("argument")(command),
];

export const argumentsOf = (node: SyntaxNode): readonly SyntaxNode[] => {
  const args = fieldsOf("argument")(node);
  return pipe(
    targetOf(node),
    Option.flatMap(({ wrapped }) => wrapped),
    Option.flatMap((word) => Arr.findFirstIndex(args, ({ id }) => id === word.id)),
    Option.match({ onNone: () => args, onSome: (index) => Arr.drop(args, index + SUBCOMMAND) }),
  );
};

export const commandNameOf = (node: SyntaxNode): Option.Option<string> =>
  pipe(
    targetOf(node),
    Option.flatMap(({ text, wrapped }) =>
      pipe(
        text,
        Option.map((name) =>
          pipe(
            wrapped,
            Option.flatMap(literalOf),
            Option.getOrElse(() => name),
          ),
        ),
      ),
    ),
  );

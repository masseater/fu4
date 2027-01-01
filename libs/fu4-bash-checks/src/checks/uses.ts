import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { descendants, fieldOf, isType } from "@r_masseater/fu4-rule-kit/syntax";
import { COMMAND_WORD } from "@r_masseater/fu4-rule-kit/words";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import type { State } from "#/findings/index.ts";
import { ancestors, argumentsOf, assignmentNameOf, commandNameOf } from "#/nodes/index.ts";

import { PROMPT_VARIABLES } from "./prompt-variables.ts";

/** @hime5 fu4-bash-checks.checks.expanded-name */
const EXPANDED = /\$\{?(?<name>\w+)/gu;

/** @hime5 fu4-bash-checks.checks.bare-name */
const BARE = /(?<name>[A-Za-z_]\w*)/gu;

/** @hime5 fu4-bash-checks.checks.identifier */
const IDENTIFIER = /^[A-Za-z_]\w*$/u;

/** @hime5 fu4-bash-checks.checks.arithmetic-tests */
const ARITHMETIC_TESTS = new Set(["-eq", "-ne", "-lt", "-le", "-gt", "-ge"]);

const namesIn =
  (pattern: RegExp) =>
  (node: SyntaxNode): readonly string[] =>
    pipe(
      Arr.fromIterable(Str.matchAll(pattern)(node.text)),
      Arr.map((match) => Rec.get(match.groups ?? {}, "name")),
      Arr.getSomes,
    );

/** @hime5 fu4-bash-checks.checks.reader */
type Reader = (node: SyntaxNode) => readonly string[];

const isOption = (node: SyntaxNode): boolean => Str.startsWith("-")(node.text);

const inCommand: Reader = (node) => {
  const args = argumentsOf(node);
  switch (Option.getOrElse(commandNameOf(node), () => "")) {
    case "trap": {
      return pipe(
        args,
        Arr.findFirst((arg) => !isOption(arg)),
        Option.match({ onNone: () => [], onSome: namesIn(EXPANDED) }),
      );
    }
    case COMMAND_WORD.alias: {
      return pipe(args, Arr.flatMap(namesIn(EXPANDED)));
    }
    default: {
      return [];
    }
  }
};

const inPrompt: Reader = (node) =>
  pipe(
    assignmentNameOf(node),
    Option.filter((name) => PROMPT_VARIABLES.has(name)),
    Option.flatMap(() => fieldOf("value")(node)),
    Option.match({ onNone: () => [], onSome: namesIn(EXPANDED) }),
  );

const inSubscript: Reader = (node) =>
  pipe(
    fieldOf("index")(node),
    Option.filter(isType("word")),
    Option.match({ onNone: () => [], onSome: namesIn(BARE) }),
  );

const inTest: Reader = (node) => {
  const extended = pipe(
    ancestors(node),
    Arr.findFirst(isType("test_command")),
    Option.exists(({ text }) => Str.startsWith("[[")(text)),
  );
  const arithmetic = Option.exists(fieldOf("operator")(node), ({ text }) =>
    ARITHMETIC_TESTS.has(text),
  );
  if (!extended || !arithmetic) {
    return [];
  }
  return pipe(
    node.namedChildren,
    Arr.filter(({ text }) => IDENTIFIER.test(text)),
    Arr.map(({ text }) => text),
  );
};

const inLoopHead: Reader = (node) =>
  pipe(
    node.namedChildren,
    Arr.filter(({ field }) => field !== "body"),
    Arr.flatMap(descendants),
    Arr.filter(isType("word")),
    Arr.flatMap(namesIn(BARE)),
  );

/** @hime5 fu4-bash-checks.checks.readers */
const READERS: Readonly<Record<string, Reader>> = {
  command: inCommand,
  variable_assignment: inPrompt,
  subscript: inSubscript,
  binary_expression: inTest,
  c_style_for_statement: inLoopHead,
};

export const checkUses =
  (state: State) =>
  (node: SyntaxNode): void => {
    for (const read of Option.toArray(Rec.get(READERS, node.type))) {
      for (const name of read(node)) {
        state.use(name);
      }
    }
  };

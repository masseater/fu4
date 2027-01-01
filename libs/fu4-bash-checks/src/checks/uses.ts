import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { descendants, fieldOf, isType } from "@r_masseater/fu4-rule-kit/syntax";
import { groupOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import {
  BASH_NODE,
  ancestors,
  argumentsOf,
  assignmentNameOf,
  commandNameOf,
  isOnlyWritten,
  letReads,
} from "#/nodes/index.ts";

import { PROMPT_VARIABLES } from "./prompt-variables.ts";
import type { State } from "./state.ts";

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
      Arr.map(groupOf("name")),
      Arr.getSomes,
    );

/** @hime5 fu4-bash-checks.checks.reader */
type Reader = (node: SyntaxNode) => readonly string[];

const isOption = (node: SyntaxNode): boolean => Str.startsWith("-")(node.text);

/** @hime5 fu4-bash-checks.checks.delayed-commands */
const DELAYED: Readonly<Record<string, Reader>> = {
  trap: (node) =>
    pipe(
      argumentsOf(node),
      Arr.findFirst((arg) => !isOption(arg)),
      Option.match({ onNone: () => [], onSome: namesIn(EXPANDED) }),
    ),
  let: letReads,
  alias: (node) => pipe(argumentsOf(node), Arr.flatMap(namesIn(EXPANDED))),
};

const inCommand: Reader = (node) =>
  pipe(
    commandNameOf(node),
    Option.flatMap((name) => Rec.get(DELAYED, name)),
    Option.match({ onNone: () => [], onSome: (read) => read(node) }),
  );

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
    Option.filter(isType(BASH_NODE.word)),
    Option.match({ onNone: () => [], onSome: namesIn(BARE) }),
  );

const inTest: Reader = (node) => {
  const extended = pipe(
    ancestors(node),
    Arr.findFirst(isType(BASH_NODE.testCommand)),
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
    Arr.filter((word) => word.type === BASH_NODE.word && !isOnlyWritten(word)),
    Arr.flatMap(namesIn(BARE)),
  );

/** @hime5 fu4-bash-checks.checks.readers */
const READERS: Readonly<Record<string, Reader>> = {
  [BASH_NODE.command]: inCommand,
  [BASH_NODE.variableAssignment]: inPrompt,
  [BASH_NODE.subscript]: inSubscript,
  [BASH_NODE.binaryExpression]: inTest,
  [BASH_NODE.cStyleForStatement]: inLoopHead,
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

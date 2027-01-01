import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { BASH_NODE } from "#/nodes/index.ts";

import { STATUS, appendAll, valueOf } from "./scope.ts";
import type { Scope, Status } from "./scope.ts";

/** @hime5 fu4-bash-checks.flow.spaceful */
const SPACEFUL = /[ \t\n*?[]/u;

/** @hime5 fu4-bash-checks.flow.word-escape */
const WORD_ESCAPE = /\\(?<char>.)/gsu;

/** @hime5 fu4-bash-checks.flow.string-escape */
const STRING_ESCAPE = /\\(?<char>[$`"\\\n])/gu;

/** @hime5 fu4-bash-checks.flow.variable-name-types */
const NAMES = new Set<string>([BASH_NODE.variableName, BASH_NODE.specialVariableName]);

/** @hime5 fu4-bash-checks.flow.raw-quote-length */
const QUOTE = 1;

export const literalStatus = (text: string): Status => {
  if (Str.isEmpty(text)) {
    return STATUS.empty;
  }
  if (SPACEFUL.test(text)) {
    return STATUS.dirty;
  }
  return STATUS.clean;
};

const nameOfChild = (child: SyntaxNode): Option.Option<string> => {
  if (NAMES.has(child.type)) {
    return Option.some(child.text);
  }
  if (child.type === BASH_NODE.subscript) {
    return pipe(
      fieldOf("name")(child),
      Option.map((name) => name.text),
    );
  }
  return Option.none();
};

export const variableOf = (node: SyntaxNode): Option.Option<string> =>
  pipe(node.namedChildren, Arr.findFirst(nameOfChild));

const isUnmodified = (node: SyntaxNode, name: string): boolean =>
  node.type === BASH_NODE.simpleExpansion || node.text === `\${${name}}`;

const variableStatus = (scope: Scope, node: SyntaxNode): Status =>
  pipe(
    variableOf(node),
    Option.filter((name) => isUnmodified(node, name)),
    Option.match({
      onNone: (): Status => STATUS.dirty,
      onSome: (name) => valueOf(name)(scope),
    }),
  );

/** @hime5 fu4-bash-checks.flow.rate */
type Rate = (scope: Scope, node: SyntaxNode) => Status;

const wordStatus: Rate = (_scope, node) =>
  literalStatus(Str.replaceAll(WORD_ESCAPE, "$<char>")(node.text));

/** @hime5 fu4-bash-checks.flow.raters */
const RATES: ReadonlyMap<string, Rate> = new Map<string, Rate>([
  [BASH_NODE.word, wordStatus],
  [BASH_NODE.number, wordStatus],
  [
    BASH_NODE.rawString,
    (_scope, node): Status => literalStatus(Str.slice(QUOTE, -QUOTE)(node.text)),
  ],
  [
    BASH_NODE.stringContent,
    (_scope, node): Status => literalStatus(Str.replaceAll(STRING_ESCAPE, "$<char>")(node.text)),
  ],
  [BASH_NODE.simpleExpansion, variableStatus],
  [BASH_NODE.expansion, variableStatus],
  [BASH_NODE.arithmeticExpansion, (): Status => STATUS.clean],
]);

/** @hime5 fu4-bash-checks.flow.compound-types */
const PARTS = new Set<string>([BASH_NODE.string, BASH_NODE.concatenation]);

const rated = (scope: Scope, node: SyntaxNode): Status =>
  pipe(
    Option.fromNullishOr(RATES.get(node.type)),
    Option.match({
      onNone: (): Status => STATUS.dirty,
      onSome: (rate) => rate(scope, node),
    }),
  );

export const valueStatus =
  (scope: Scope) =>
  (node: SyntaxNode): Status => {
    if (PARTS.has(node.type)) {
      const partStatus = valueStatus(scope);
      return appendAll(pipe(node.namedChildren, Arr.map(partStatus)));
    }
    return rated(scope, node);
  };

export const isCleanRead =
  (scope: Scope) =>
  (node: SyntaxNode): boolean =>
    pipe(
      variableOf(node),
      Option.exists((name) => valueOf(name)(scope) === STATUS.clean),
    );

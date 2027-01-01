import { SHELL } from "@r_masseater/fu4-rule-kit/commands";
import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf, fieldsOf } from "@r_masseater/fu4-rule-kit/syntax";
import { baseName } from "@r_masseater/quinvaro";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import {
  BASH_NODE,
  ancestors,
  assignmentNameOf,
  commandNameOf,
  contains,
  keywordOf,
  literalOf,
} from "#/nodes/index.ts";

import { PROMPT_VARIABLES } from "./prompt-variables.ts";
import { report } from "./state.ts";
import type { State } from "./state.ts";

/** @hime5 fu4-bash-checks.checks.quote-length */
const QUOTE = 1;

/** @hime5 fu4-bash-checks.checks.path-depth */
const PATH_DEPTH = 2;

/** @hime5 fu4-bash-checks.checks.expression */
const EXPRESSION = /\$[{(0-9a-zA-Z_]|`[^`]+`/u;

/** @hime5 fu4-bash-checks.checks.sed-contra */
const SED_CONTRA =
  /\$[acdgGilpPsxy](?:$|[^a-zA-Z])|\$\{[ \t\n\v\f\r]*(?:$|\/|[acdgGilpPsxy](?:$|[^a-zA-Z]))/u;

/** @hime5 fu4-bash-checks.checks.exec-flags */
const EXEC_FLAGS = new Set(["-exec", "-execdir", "-ok", "-okdir"]);

/** @hime5 fu4-bash-checks.checks.statements */
const STATEMENTS = new Set<string>([
  BASH_NODE.variableAssignment,
  BASH_NODE.testCommand,
  BASH_NODE.ifStatement,
  BASH_NODE.whileStatement,
  BASH_NODE.forStatement,
  BASH_NODE.cStyleForStatement,
  BASH_NODE.caseStatement,
  BASH_NODE.subshell,
  BASH_NODE.compoundStatement,
  BASH_NODE.functionDefinition,
  BASH_NODE.unsetCommand,
  BASH_NODE.negatedCommand,
  BASH_NODE.program,
]);

/** @hime5 fu4-bash-checks.checks.ok-commands */
const OK_COMMANDS = [
  "trap",
  SHELL.sh,
  SHELL.bash,
  "ksh",
  SHELL.zsh,
  "ssh",
  "eval",
  "xprop",
  "alias",
  "sudo",
  "doas",
  "run0",
  "docker",
  "podman",
  "oc",
  "dpkg-query",
  "jq",
  "yq",
  "rename",
  "rg",
  "unset",
  "git filter-branch",
  "mumps -run %XCMD",
  "mumps -run LOOP%XCMD",
] as const;

/** @hime5 fu4-bash-checks.checks.shells */
const SHELLS = [
  SHELL.sh,
  SHELL.bash,
  "dash",
  "ash",
  "ksh",
  "ksh88",
  "ksh93",
  "mksh",
  "oksh",
  SHELL.zsh,
] as const;

/** @hime5 fu4-bash-checks.checks.dash-c */
const DASH_C = /^-[a-zA-Z]*c[a-zA-Z]*$/u;

/** @hime5 fu4-bash-checks.checks.valued-flags */
const VALUED_FLAGS = new Set(["-o", "+o", "-O", "+O"]);

/** @hime5 fu4-bash-checks.checks.value-step */
const VALUE = 1;

const isListed = (names: readonly string[], name: string): boolean => Arr.contains(names, name);

const literalTexts = (node: SyntaxNode): readonly Option.Option<string>[] =>
  pipe(
    [...Option.toArray(fieldOf("name")(node)), ...fieldsOf("argument")(node)],
    Arr.map(literalOf),
  );

const findCommand = (node: SyntaxNode): string =>
  pipe(
    literalTexts(node),
    Arr.dropWhile((text) => !Option.exists(text, (found) => EXEC_FLAGS.has(found))),
    Arr.get(QUOTE),
    Option.flatten,
    Option.getOrElse(() => "find"),
  );

const prefixed = (node: SyntaxNode, words: readonly string[]): boolean => {
  const texts = literalTexts(node);
  return pipe(
    words,
    Arr.every((word, index) =>
      pipe(
        Arr.get(texts, index),
        Option.flatten,
        Option.exists((text) => text === word),
      ),
    ),
  );
};

const mumpsCommand = (node: SyntaxNode): string => {
  if (prefixed(node, ["mumps", "-run", "%XCMD"])) {
    return "mumps -run %XCMD";
  }
  if (prefixed(node, ["mumps", "-run", "LOOP%XCMD"])) {
    return "mumps -run LOOP%XCMD";
  }
  return "mumps";
};

const commandOf = (node: SyntaxNode): string => {
  const name = pipe(
    commandNameOf(node),
    Option.map(baseName),
    Option.getOrElse(() => ""),
  );
  switch (name) {
    case "find": {
      return findCommand(node);
    }
    case "git": {
      if (prefixed(node, ["git", "filter-branch"])) {
        return "git filter-branch";
      }
      return "git";
    }
    case "mumps": {
      return mumpsCommand(node);
    }
    default: {
      return name;
    }
  }
};

const closestNode = (node: SyntaxNode): Option.Option<SyntaxNode> => {
  for (const parent of ancestors(node)) {
    if (parent.type === BASH_NODE.command || parent.type === BASH_NODE.declarationCommand) {
      return Option.some(parent);
    }
    if (parent.type === BASH_NODE.redirectedStatement) {
      return pipe(
        fieldOf("body")(parent),
        Option.filter((body) => body.type === BASH_NODE.command),
      );
    }
    if (
      STATEMENTS.has(parent.type) &&
      !(
        parent.type === BASH_NODE.variableAssignment &&
        Option.exists(
          Option.fromNullishOr(parent.parent),
          (owner) => owner.type === BASH_NODE.command,
        )
      )
    ) {
      return Option.none();
    }
  }
  return Option.none();
};

const nameOf = (command: SyntaxNode): string => {
  if (command.type === BASH_NODE.declarationCommand) {
    return keywordOf(command);
  }
  return commandOf(command);
};

const endsWithDashC = (options: readonly string[]): boolean => {
  const [flag = "", ...rest] = options;
  if (Arr.isReadonlyArrayEmpty(rest)) {
    return DASH_C.test(flag);
  }
  if (VALUED_FLAGS.has(flag)) {
    return endsWithDashC(Arr.drop(rest, VALUE));
  }
  if (Str.startsWith("-")(flag) || Str.startsWith("+")(flag)) {
    return endsWithDashC(rest);
  }
  return false;
};

const isShellInvocation = (words: readonly string[]): boolean =>
  Option.exists(
    Arr.head(words),
    (first) => isListed(SHELLS, baseName(first)) && endsWithDashC(Arr.drop(words, VALUE)),
  );

const anyTail = (words: readonly string[]): boolean =>
  Arr.isReadonlyArrayNonEmpty(words) &&
  (isShellInvocation(words) || anyTail(Arr.drop(words, VALUE)));

const isShellScriptArgument = (node: SyntaxNode, command: SyntaxNode): boolean => {
  if (command.type !== BASH_NODE.command) {
    return false;
  }
  const words = [...Option.toArray(fieldOf("name")(command)), ...fieldsOf("argument")(command)];
  const before = pipe(
    words,
    Arr.takeWhile((word) => !contains(node)(word)),
    Arr.map((word) => Option.getOrElse(literalOf(word), () => "")),
  );
  return anyTail(before);
};

const isOkAssignment = (node: SyntaxNode): boolean =>
  pipe(
    ancestors(node),
    Arr.take(PATH_DEPTH),
    Arr.some(
      (parent) =>
        Option.exists(assignmentNameOf(parent), (name) => PROMPT_VARIABLES.has(name)) ||
        (parent.type === BASH_NODE.unaryExpression &&
          pipe(
            parent.children,
            Arr.some((child) => child.text === "-v"),
          )),
    ),
  );

const isProbablyOk = (
  node: SyntaxNode,
  found: Option.Option<SyntaxNode>,
  command: string,
): boolean =>
  isOkAssignment(node) ||
  isListed(OK_COMMANDS, command) ||
  Str.endsWith("awk")(command) ||
  Str.startsWith("perl")(command) ||
  Option.exists(found, (each) => isShellScriptArgument(node, each));

export const checkSingleQuoted =
  (state: State) =>
  (node: SyntaxNode): void => {
    const text = Str.slice(QUOTE, -QUOTE)(node.text);
    if (!EXPRESSION.test(text)) {
      return;
    }
    const found = closestNode(node);
    const command = Option.match(found, { onNone: () => "", onSome: nameOf });
    const quiet =
      (command === "sed" && SED_CONTRA.test(text)) ||
      (command !== "sed" && isProbablyOk(node, found, command));
    if (!quiet) {
      report({ state, code: "singleQuotedExpression" })(node);
    }
  };

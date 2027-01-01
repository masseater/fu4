import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import {
  descendants,
  descendantsOfType,
  fieldOf,
  isType,
  parentOf,
} from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import {
  BASH_NODE,
  ancestors,
  commandWrites,
  descriptorOf,
  hasAllexport,
  isAppending,
  keywordOf,
  sameNode,
  targetOf,
} from "#/nodes/index.ts";

import { INTERNAL_VARIABLES } from "./internal-variables.ts";
import { findingAt, report } from "./state.ts";
import type { State } from "./state.ts";

/** @hime5 fu4-bash-checks.checks.named-kinds */
const NAMED = new Set<string>([BASH_NODE.variableAssignment, BASH_NODE.subscript]);

/** @hime5 fu4-bash-checks.checks.flag-offset */
const FLAG = 1;

const declarationFlags = (node: SyntaxNode): string =>
  pipe(
    node.namedChildren,
    Arr.filter((child) => child.type === BASH_NODE.word && Str.startsWith("-")(child.text)),
    Arr.map((child) => Str.slice(FLAG)(child.text)),
    Arr.join(""),
  );

const declaresAssociative = (node: SyntaxNode): boolean =>
  node.type === BASH_NODE.declarationCommand && Str.includes("A")(declarationFlags(node));

export const associativeNames = (root: SyntaxNode): ReadonlySet<string> => {
  const names = pipe(
    descendants(root),
    Arr.filter(declaresAssociative),
    Arr.flatMap(descendantsOfType(BASH_NODE.variableName)),
    Arr.map(({ text }) => text),
  );
  return new Set(names);
};

const isAssignmentOnly = (command: SyntaxNode): boolean =>
  Option.exists(fieldOf("name")(command), (name) =>
    pipe(
      name.children,
      Arr.some((child) => child.isMissing),
    ),
  );

const isExportingDeclaration = (node: SyntaxNode): boolean =>
  keywordOf(node) === "export" || Str.includes("x")(declarationFlags(node));

const isExported = (node: SyntaxNode): boolean =>
  Option.exists(
    parentOf(node),
    (parent) =>
      (parent.type === BASH_NODE.command && !isAssignmentOnly(parent)) ||
      (parent.type === BASH_NODE.declarationCommand && isExportingDeclaration(parent)),
  );

const assignedName = (node: SyntaxNode): Option.Option<string> =>
  pipe(
    targetOf(node),
    Option.map(({ name }) => name),
    Option.filter((name) => !Str.startsWith("_")(name)),
  );

const declaredHere = (node: SyntaxNode): Option.Option<string> =>
  Option.filter(assignedName(node), () =>
    Option.exists(parentOf(node), isType(BASH_NODE.declarationCommand)),
  );

export const checkAssignment =
  (state: State) =>
  (node: SyntaxNode): void => {
    if (isExported(node)) {
      for (const name of Option.toArray(declaredHere(node))) {
        state.use(name);
      }
      return;
    }
    if (isAppending(node)) {
      for (const name of Option.toArray(assignedName(node))) {
        state.use(name);
      }
      return;
    }
    for (const name of Option.toArray(assignedName(node))) {
      state.assign(findingAt({ state, code: "unusedVariable" })(node, name));
    }
  };

const isAssignedName = (node: SyntaxNode): boolean =>
  Option.exists(
    parentOf(node),
    (parent) =>
      NAMED.has(parent.type) &&
      Option.exists(fieldOf("name")(parent), sameNode(node)) &&
      (parent.type === BASH_NODE.variableAssignment ||
        Option.exists(parentOf(parent), (grand) => grand.type === BASH_NODE.variableAssignment)),
  );

const isLoopVariable = (node: SyntaxNode): boolean =>
  node.field === "variable" &&
  Option.exists(parentOf(node), (parent) => parent.type === BASH_NODE.forStatement);

const isUnset = (node: SyntaxNode): boolean =>
  Option.exists(parentOf(node), isType(BASH_NODE.unsetCommand));

export const checkName =
  (state: State) =>
  (node: SyntaxNode): void => {
    if (isAssignedName(node) || isLoopVariable(node) || isUnset(node)) {
      return;
    }
    const declaration = pipe(
      parentOf(node),
      Option.filter((parent) => parent.type === BASH_NODE.declarationCommand),
    );
    if (Option.isSome(declaration) && !isExportingDeclaration(declaration.value)) {
      state.assign(findingAt({ state, code: "unusedVariable" })(node, node.text));
      return;
    }
    state.use(node.text);
  };

export const checkDeclaration =
  (state: State) =>
  (node: SyntaxNode): void => {
    const inFunction = pipe(
      ancestors(node),
      Arr.some((parent) => parent.type === BASH_NODE.functionDefinition),
    );
    if (Str.startsWith("local")(node.text) && !inFunction) {
      report({ state, code: "localOutsideFunction" })(node);
    }
  };

/** @hime5 fu4-bash-checks.checks.declaring-builtins */
const DECLARING = new Set(["local", "declare", "export", "readonly", "typeset"]);

/** @hime5 fu4-bash-checks.checks.scoped-builtins */
const SCOPED = new Set(["local", "declare", "typeset"]);

/** @hime5 fu4-bash-checks.checks.substitution-kinds */
const SUBSTITUTIONS = new Set<string>([BASH_NODE.commandSubstitution]);

/** @hime5 fu4-bash-checks.checks.compound-word-kinds */
const WORDS = new Set<string>([BASH_NODE.string, BASH_NODE.concatenation]);

const hasSubstitution = (node: SyntaxNode): boolean =>
  SUBSTITUTIONS.has(node.type) ||
  (WORDS.has(node.type) && pipe(node.namedChildren, Arr.some(hasSubstitution)));

const isInFunction = (node: SyntaxNode): boolean =>
  pipe(
    ancestors(node),
    Arr.some((parent) => parent.type === BASH_NODE.functionDefinition),
  );

const isLocalReadonly = (node: SyntaxNode, keyword: string): boolean => {
  const flags = declarationFlags(node);
  const local = !Str.includes("g")(flags) && SCOPED.has(keyword) && isInFunction(node);
  return local && (keyword === "readonly" || Str.includes("r")(flags));
};

export const checkMaskedReturns =
  (state: State) =>
  (node: SyntaxNode): void => {
    const keyword = keywordOf(node);
    if (!DECLARING.has(keyword) || isLocalReadonly(node, keyword)) {
      return;
    }
    const masked = pipe(
      node.namedChildren,
      Arr.filter(
        (child) =>
          child.type === BASH_NODE.variableAssignment &&
          Option.exists(fieldOf("value")(child), hasSubstitution),
      ),
    );
    for (const child of masked) {
      report({ state, code: "maskedReturn" })(child);
    }
  };

export const checkLoopVariable =
  (state: State) =>
  (node: SyntaxNode): void => {
    for (const variable of Option.toArray(fieldOf("variable")(node))) {
      state.assign(findingAt({ state, code: "unusedVariable" })(node, variable.text));
    }
  };

export const checkCommandWrites =
  (state: State) =>
  (node: SyntaxNode): void => {
    for (const write of commandWrites(node)) {
      if (Option.isSome(descriptorOf(write.node))) {
        state.use(write.name);
      } else {
        state.assign(findingAt({ state, code: "unusedVariable" })(write.node, write.name));
      }
    }
  };

/** @hime5 fu4-bash-checks.checks.set-test-operators */
const TESTED = new Set(["-v", "-R"]);

/** @hime5 fu4-bash-checks.checks.subscript-name */
const SUBSCRIPT = /^(?<name>[A-Za-z_]\w*)/u;

export const checkTestUse =
  (state: State) =>
  (node: SyntaxNode): void => {
    const tested = pipe(
      node.children,
      Arr.some((child) => TESTED.has(child.text)),
    );
    if (!tested) {
      return;
    }
    for (const operand of Arr.drop(node.namedChildren, FLAG)) {
      const name = pipe(
        Option.fromNullishOr(SUBSCRIPT.exec(operand.text)),
        Option.flatMap((match) => Option.fromNullishOr(match.groups)),
        Option.flatMap((groups) => Option.fromNullishOr(groups["name"])),
      );
      for (const found of Option.toArray(name)) {
        state.use(found);
      }
    }
  };

const isReportedUnused = (name: string): boolean =>
  !INTERNAL_VARIABLES.has(name) && !Str.startsWith("_")(name);

export const unusedReported = (root: SyntaxNode): ((name: string) => boolean) => {
  if (hasAllexport(root)) {
    return () => false;
  }
  return isReportedUnused;
};

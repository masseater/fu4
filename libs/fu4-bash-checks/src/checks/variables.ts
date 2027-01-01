import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import {
  descendants,
  descendantsOfType,
  fieldOf,
  isType,
  parentOf,
} from "@r_masseater/fu4-rule-kit/syntax";
import { groupOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import {
  BASH_NODE,
  ancestors,
  arithmeticWrites,
  commandWrites,
  SCOPED_BUILTINS,
  flagsOf,
  hasAllexport,
  isAppending,
  isArithmeticCommand,
  isAssignmentOnly,
  isOnlyWritten,
  keywordOf,
  sameNode,
  targetOf,
  COMPOUND_WORDS,
} from "#/nodes/index.ts";
import type { Write } from "#/nodes/index.ts";

import { INTERNAL_VARIABLES } from "./internal-variables.ts";
import { findingAt, report } from "./state.ts";
import type { State } from "./state.ts";

/** @hime5 fu4-bash-checks.checks.named-kinds */
const NAMED = new Set<string>([BASH_NODE.variableAssignment, BASH_NODE.subscript]);

/** @hime5 fu4-bash-checks.checks.flag-offset */
const FLAG = 1;

const declaresAssociative = (node: SyntaxNode): boolean =>
  node.type === BASH_NODE.declarationCommand && Str.includes("A")(flagsOf("-")(node));

export const associativeNames = (root: SyntaxNode): ReadonlySet<string> => {
  const names = pipe(
    descendants(root),
    Arr.filter(declaresAssociative),
    Arr.flatMap(descendantsOfType(BASH_NODE.variableName)),
    Arr.map(({ text }) => text),
  );
  return new Set(names);
};

const isExportingDeclaration = (node: SyntaxNode): boolean =>
  keywordOf(node) === "export" || Str.includes("x")(flagsOf("-")(node));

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

const assignedOutsideHead = (node: SyntaxNode): Option.Option<string> =>
  Option.filter(
    assignedName(node),
    () => !Option.exists(parentOf(node), isType(BASH_NODE.cStyleForStatement)),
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
    for (const name of Option.toArray(assignedOutsideHead(node))) {
      state.assign(findingAt("unusedVariable")(node, name));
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
    if (isAssignedName(node) || isOnlyWritten(node) || isLoopVariable(node) || isUnset(node)) {
      return;
    }
    const declaration = pipe(
      parentOf(node),
      Option.filter((parent) => parent.type === BASH_NODE.declarationCommand),
    );
    if (Option.isSome(declaration) && !isExportingDeclaration(declaration.value)) {
      state.assign(findingAt("unusedVariable")(node, node.text));
      return;
    }
    state.use(node.text);
  };

const isInFunction = (node: SyntaxNode): boolean =>
  pipe(
    ancestors(node),
    Arr.some((parent) => parent.type === BASH_NODE.functionDefinition),
  );

export const checkDeclaration =
  (state: State) =>
  (node: SyntaxNode): void => {
    if (Str.startsWith("local")(node.text) && !isInFunction(node)) {
      report({ state, code: "localOutsideFunction" })(node);
    }
  };

/** @hime5 fu4-bash-checks.checks.declaring-builtins */
const DECLARING = new Set(["local", "declare", "export", "readonly", "typeset"]);

const hasSubstitution = (node: SyntaxNode): boolean =>
  node.type === BASH_NODE.commandSubstitution ||
  (COMPOUND_WORDS.has(node.type) && pipe(node.namedChildren, Arr.some(hasSubstitution)));

const isLocalReadonly = (node: SyntaxNode, keyword: string): boolean => {
  const flags = flagsOf("-")(node);
  const local = !Str.includes("g")(flags) && SCOPED_BUILTINS.has(keyword) && isInFunction(node);
  return local && Str.includes("r")(flags);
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
      state.assign(findingAt("unusedVariable")(node, variable.text));
    }
  };

const checkWrites = (state: State, writes: readonly Write[]): void => {
  for (const write of writes) {
    if (write.reads) {
      state.use(write.name);
    } else {
      state.assign(findingAt("unusedVariable")(write, write.name));
    }
  }
};

export const checkCommandWrites =
  (state: State) =>
  (node: SyntaxNode): void => {
    checkWrites(state, commandWrites(node));
  };

export const checkArithmeticWrites =
  (state: State) =>
  (node: SyntaxNode): void => {
    const written = pipe(
      node.namedChildren,
      Arr.filter(({ field }) => field !== "body"),
    );
    if (node.type !== BASH_NODE.compoundStatement || isArithmeticCommand(node)) {
      checkWrites(state, arithmeticWrites(written));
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
      const name = pipe(SUBSCRIPT.exec(operand.text), groupOf("name"));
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

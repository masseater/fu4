import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf, fieldsOf } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { BASH_NODE, splitAtThen, statementsOf } from "#/nodes/index.ts";

import { report } from "./state.ts";
import type { State } from "./state.ts";

/** @hime5 fu4-bash-checks.checks.minimum-appends */
const MINIMUM_APPENDS = 3;

/** @hime5 fu4-bash-checks.checks.only-statement */
const ONLY_STATEMENT = 1;

/** @hime5 fu4-bash-checks.checks.following-element */
const FOLLOWING_ELEMENT = 1;

const BLOCKS = new Set<string>([
  BASH_NODE.program,
  BASH_NODE.compoundStatement,
  BASH_NODE.subshell,
  BASH_NODE.doGroup,
  BASH_NODE.commandSubstitution,
  BASH_NODE.elseClause,
]);

/** @hime5 fu4-bash-checks.checks.ls-sinks */
const LS_SINKS = new Set(["grep", "xargs"]);

const sequencesOf = (node: SyntaxNode): readonly (readonly SyntaxNode[])[] => {
  if (BLOCKS.has(node.type)) {
    return [statementsOf(node.children)];
  }
  if (node.type === BASH_NODE.ifStatement || node.type === BASH_NODE.elifClause) {
    const { condition, body } = splitAtThen(node);
    return [condition, body];
  }
  if (node.type === BASH_NODE.whileStatement) {
    return [fieldsOf("condition")(node)];
  }
  return [];
};

const isAppend = (redirect: SyntaxNode): boolean =>
  redirect.type === BASH_NODE.fileRedirect &&
  pipe(
    redirect.children,
    Arr.some((child) => !child.named && child.type === ">>"),
  );

/** @hime5 fu4-bash-checks.checks.target */
interface Target {
  readonly file: string;
  readonly at: SyntaxNode;
}

const targetOf = (node: SyntaxNode): Option.Option<Target> => {
  if (node.type === BASH_NODE.pipeline) {
    return pipe(Arr.last(statementsOf(node.children)), Option.flatMap(targetOf));
  }
  if (node.type !== BASH_NODE.redirectedStatement) {
    return Option.none();
  }
  return pipe(
    fieldsOf("redirect")(node),
    Arr.findFirst(isAppend),
    Option.flatMap(fieldOf("destination")),
    Option.map((file) => ({ file: file.text, at: node })),
  );
};

const sameFile = (left: Option.Option<Target>, right: Option.Option<Target>): boolean =>
  Option.isSome(left) && Option.isSome(right) && left.value.file === right.value.file;

const appendGroups = (statements: readonly SyntaxNode[]): readonly SyntaxNode[] => {
  const targets = pipe(statements, Arr.map(targetOf));
  if (!Arr.isReadonlyArrayNonEmpty(targets)) {
    return [];
  }
  return pipe(
    targets,
    Arr.groupWith(sameFile),
    Arr.filter((group) => group.length >= MINIMUM_APPENDS),
    Arr.flatMap((group) => Option.toArray(Arr.headNonEmpty(group))),
    Arr.map((target) => target.at),
  );
};

export const checkSequence =
  (state: State) =>
  (node: SyntaxNode): void => {
    for (const statements of sequencesOf(node)) {
      for (const at of appendGroups(statements)) {
        report({ state, code: "multipleAppends" })(at);
      }
    }
  };

const isInExpansion = (node: SyntaxNode): boolean =>
  Option.exists(
    Option.fromNullishOr(node.parent),
    (parent) =>
      parent.type === BASH_NODE.commandSubstitution &&
      statementsOf(parent.children).length === ONLY_STATEMENT,
  );

export const checkRedirect =
  (state: State) =>
  (node: SyntaxNode): void => {
    const dangling =
      Option.isNone(fieldOf("body")(node)) &&
      !Option.exists(
        Option.fromNullishOr(node.parent),
        (parent) => parent.type === BASH_NODE.pipeline,
      ) &&
      !isInExpansion(node);
    if (!dangling) {
      return;
    }
    for (const redirect of Option.toArray(Arr.head(fieldsOf("redirect")(node)))) {
      report({ state, code: "redirectedNowhere" })(redirect);
    }
  };

const commandOf = (node: SyntaxNode): Option.Option<SyntaxNode> => {
  if (node.type === BASH_NODE.command) {
    return Option.some(node);
  }
  if (node.type === BASH_NODE.redirectedStatement) {
    return pipe(fieldOf("body")(node), Option.flatMap(commandOf));
  }
  return Option.none();
};

const firstWordOf = (node: SyntaxNode): string =>
  pipe(
    commandOf(node),
    Option.flatMap(fieldOf("name")),
    Option.map((name) => name.text),
    Option.getOrElse(() => ""),
  );

const hasNoSort = (node: SyntaxNode): boolean =>
  pipe(
    commandOf(node),
    Option.map(fieldsOf("argument")),
    Option.exists(Arr.some((arg) => Str.startsWith("-")(arg.text) && Str.includes("N")(arg.text))),
  );

export const checkPipeline =
  (state: State) =>
  (node: SyntaxNode): void => {
    const elements = statementsOf(node.children);
    const words = pipe(elements, Arr.map(firstWordOf));
    const pairs = Arr.zip(words, Arr.drop(words, FOLLOWING_ELEMENT));
    const piped = pipe(
      pairs,
      Arr.some(([left, right]) => left === "ls" && LS_SINKS.has(right)),
    );
    if (piped) {
      return;
    }
    const listed = pipe(
      Arr.zip(elements, Arr.drop(words, FOLLOWING_ELEMENT)),
      Arr.filter(([element]) => firstWordOf(element) === "ls" && !hasNoSort(element)),
    );
    for (const [element] of listed) {
      report({ state, code: "lsInPipeline" })(element);
    }
  };

import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf, isType } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, pipe } from "effect";

import { BASH_NODE } from "./bash-node.ts";
import { ancestors, sameNode } from "./node.ts";
import { IDENTIFIER } from "./write.ts";
import type { Write } from "./write.ts";

/** @hime5 fu4-bash-checks.nodes.assign-operator */
const ASSIGN = "=";

/** @hime5 fu4-bash-checks.nodes.write-operators */
const isWriteOperator = isType(
  ASSIGN,
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "<<=",
  ">>=",
  "&=",
  "^=",
  "|=",
  "++",
  "--",
);

/** @hime5 fu4-bash-checks.nodes.writing-expressions */
const isWritingExpression = isType(
  BASH_NODE.binaryExpression,
  BASH_NODE.postfixExpression,
  BASH_NODE.unaryExpression,
  BASH_NODE.variableAssignment,
);

/** @hime5 fu4-bash-checks.nodes.other-scope */
const isOtherScope = isType(
  BASH_NODE.arithmeticExpansion,
  BASH_NODE.commandSubstitution,
  BASH_NODE.processSubstitution,
);

/** @hime5 fu4-bash-checks.nodes.expression-depth */
const DEPTH = 2;

/** @hime5 fu4-bash-checks.nodes.arithmetic-write */
interface ArithmeticWrite extends Write {
  readonly target: SyntaxNode;
}

const targetIn = (expression: SyntaxNode): Option.Option<SyntaxNode> =>
  pipe(
    Arr.head(expression.namedChildren),
    Option.flatMap((first) => {
      if (first.type === BASH_NODE.binaryExpression) {
        return Arr.last(first.namedChildren);
      }
      return Option.some(first);
    }),
  );

const nameIn = (target: SyntaxNode): SyntaxNode => {
  if (target.type !== BASH_NODE.subscript) {
    return target;
  }
  return Option.getOrElse(fieldOf("name")(target), () => target);
};

const writeOf = (expression: SyntaxNode): Option.Option<ArithmeticWrite> => {
  const operator = Arr.findFirst(expression.children, isWriteOperator);
  if (!isWritingExpression(expression) || Option.isNone(operator)) {
    return Option.none();
  }
  return pipe(
    targetIn(expression),
    Option.map((written) => {
      const target = nameIn(written);
      return {
        target,
        name: target.text,
        start: operator.value.start,
        integer: target === written,
        reads: operator.value.type !== ASSIGN,
      };
    }),
    Option.filter(({ name }) => IDENTIFIER.test(name)),
  );
};

const expressionsIn = (node: SyntaxNode): readonly SyntaxNode[] => {
  if (isOtherScope(node)) {
    return [];
  }
  return [node, ...pipe(node.namedChildren, Arr.flatMap(expressionsIn))];
};

export const arithmeticWrites = (expressions: readonly SyntaxNode[]): readonly Write[] =>
  pipe(expressions, Arr.flatMap(expressionsIn), Arr.map(writeOf), Arr.getSomes);

export const isOnlyWritten = (name: SyntaxNode): boolean =>
  pipe(
    Arr.take(ancestors(name), DEPTH),
    Arr.map(writeOf),
    Arr.getSomes,
    Arr.some((write) => !write.reads && sameNode(name)(write.target)),
  );

import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { anyWithin, fieldTextOf } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { ancestorsBy } from "./ancestors.ts";

export const parentOf = (node: SyntaxNode): Option.Option<SyntaxNode> =>
  Option.fromNullishOr(node.parent);

export const firstNamed = (node: SyntaxNode): Option.Option<SyntaxNode> =>
  Arr.head(node.namedChildren);

export const sameNode =
  (node: SyntaxNode) =>
  (other: SyntaxNode): boolean =>
    other.id === node.id;

export const contains =
  (node: SyntaxNode) =>
  (word: SyntaxNode): boolean =>
    word.start <= node.start && node.end <= word.end;

export const isArithmeticCommand = (node: SyntaxNode): boolean =>
  node.type === "compound_statement" && Str.startsWith("((")(node.text);

const isMissingName = (node: SyntaxNode): boolean =>
  node.isMissing &&
  Option.exists(
    parentOf(node),
    (parent) =>
      parent.type === "command_name" &&
      Option.exists(parentOf(parent), (command) =>
        pipe(
          command.namedChildren,
          Arr.some((child) => child.type === "variable_assignment"),
        ),
      ),
  );

export const isBroken = (node: SyntaxNode): boolean =>
  node.isError || (node.isMissing && !isMissingName(node));

const holdsBroken = anyWithin(isBroken);

export const hasError = (root: SyntaxNode): boolean => root.hasError && holdsBroken(root);

export const ancestors: (node: SyntaxNode) => readonly SyntaxNode[] = ancestorsBy(parentOf);

export const keywordOf = (node: SyntaxNode): string =>
  pipe(
    Arr.head(node.children),
    Option.map((child) => child.text),
    Option.getOrElse(() => ""),
  );

export const assignmentNameOf = (node: SyntaxNode): Option.Option<string> =>
  Option.filter(fieldTextOf("name")(node), () => node.type === "variable_assignment");

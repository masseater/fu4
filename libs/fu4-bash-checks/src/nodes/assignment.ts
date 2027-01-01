import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { fieldOf } from "@r_masseater/fu4-rule-kit/syntax";
import { Array as Arr, Option, pipe } from "effect";

import { BASH_NODE } from "./bash-node.ts";

/** @hime5 fu4-bash-checks.nodes.target */
export interface Target {
  readonly name: string;
  readonly subscript: boolean;
}

export const isAppending = (node: SyntaxNode): boolean =>
  pipe(
    node.children,
    Arr.some((child) => !child.named && child.type === "+="),
  );

export const targetOf = (node: SyntaxNode): Option.Option<Target> =>
  pipe(
    fieldOf("name")(node),
    Option.flatMap((name) => {
      if (name.type === BASH_NODE.subscript) {
        return pipe(
          fieldOf("name")(name),
          Option.map((found): Target => ({ name: found.text, subscript: true })),
        );
      }
      return Option.some({ name: name.text, subscript: false });
    }),
  );

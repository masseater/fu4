import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, String as Str } from "effect";

import type { CodeName } from "#/codes/index.ts";
import type { Finding } from "#/findings/index.ts";

/** @hime5 fu4-bash-checks.checks.tab-width */
const TAB_WIDTH = 8;

/** @hime5 fu4-bash-checks.checks.one-based */
const FIRST = 1;

/** @hime5 fu4-bash-checks.checks.zero */
const NONE = 0;

/** @hime5 fu4-bash-checks.checks.state */
export interface State {
  readonly source: string;
  readonly cleanReads: ReadonlySet<number>;
  readonly associative: ReadonlySet<string>;
  readonly add: (finding: Finding) => void;
  readonly assign: (finding: Finding) => void;
  readonly use: (name: string) => void;
}

const advance = (column: number, char: string): number => {
  if (char === "\t") {
    return column + TAB_WIDTH - (column % TAB_WIDTH);
  }
  return column + FIRST;
};

const widthOf = (text: string): number => {
  let column = NONE;
  for (const char of text) {
    column = advance(column, char);
  }
  return column;
};

/** @hime5 fu4-bash-checks.checks.at */
export interface At {
  readonly state: State;
  readonly code: CodeName;
}

export const findingAt =
  ({ state, code }: At) =>
  (node: SyntaxNode, subject: string): Finding => {
    const lines = Str.split("\n")(Str.slice(NONE, node.start)(state.source));
    const last = Option.getOrElse(Arr.last(lines), () => "");
    return {
      code,
      start: node.start,
      line: lines.length,
      column: widthOf(last) + FIRST,
      subject,
    };
  };

export const report =
  (at: At) =>
  (node: SyntaxNode): void => {
    at.state.add(findingAt(at)(node, ""));
  };

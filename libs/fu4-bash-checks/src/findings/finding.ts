import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, Order, Record as Rec, String as Str, pipe } from "effect";

import { CODES } from "#/codes/index.ts";
import type { CodeName } from "#/codes/index.ts";

/** @hime5 fu4-bash-checks.findings.tab-width */
const TAB_WIDTH = 8;

/** @hime5 fu4-bash-checks.findings.one-based */
const FIRST = 1;

/** @hime5 fu4-bash-checks.findings.zero */
const NONE = 0;

/** @hime5 fu4-bash-checks.findings.finding */
export interface Finding {
  readonly code: CodeName;
  readonly start: number;
  readonly line: number;
  readonly column: number;
  readonly subject: string;
}

/** @hime5 fu4-bash-checks.findings.state */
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

/** @hime5 fu4-bash-checks.findings.at */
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

const messageOf = ({ code, subject }: Finding): string => {
  const { message } = CODES[code];
  if (Str.isEmpty(subject)) {
    return message;
  }
  return `${subject} ${message}`;
};

export const describeFinding = (finding: Finding): string => {
  const { level, number } = CODES[finding.code];
  return `SC${String(number)}:${level}:${String(finding.line)}:${String(finding.column)}: ${messageOf(finding)}`;
};

/** @hime5 fu4-bash-checks.findings.code-order */
const ORDER = Rec.keys(CODES);

const rankOf = (finding: Finding): number =>
  pipe(
    ORDER,
    Arr.findFirstIndex((code) => code === finding.code),
    Option.getOrElse(() => NONE),
  );

const byLine = Order.mapInput(Order.Number, (finding: Finding) => finding.line);

const byColumn = Order.mapInput(Order.Number, (finding: Finding) => finding.column);

const byCode = Order.mapInput(Order.Number, rankOf);

const byPosition = pipe(byLine, Order.combine(byColumn), Order.combine(byCode));

export const sortedFindings = (findings: readonly Finding[]): readonly Finding[] =>
  Arr.sort(findings, byPosition);

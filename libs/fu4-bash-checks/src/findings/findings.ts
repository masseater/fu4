import { Array as Arr, String as Str } from "effect";

import { CODES } from "#/codes/index.ts";
import type { CodeName } from "#/codes/index.ts";

/** @hime5 fu4-bash-checks.findings.finding */
export interface Finding {
  readonly code: CodeName;
  readonly start: number;
  readonly subject: string;
}

/** @hime5 fu4-bash-checks.findings.tab-width */
const TAB_WIDTH = 8;

/** @hime5 fu4-bash-checks.findings.columns-from-one */
const COLUMNS_FROM_ONE = 1;

/** @hime5 fu4-bash-checks.findings.source-start */
const SOURCE_START = 0;

/** @hime5 fu4-bash-checks.findings.line-start */
const LINE_START = 0;

const advance = (column: number, char: string): number => {
  if (char === "\t") {
    return column + TAB_WIDTH - (column % TAB_WIDTH);
  }
  return column + COLUMNS_FROM_ONE;
};

const placeIn = (source: string, start: number): string => {
  const lines = Str.split("\n")(Str.slice(SOURCE_START, start)(source));
  let column = LINE_START;
  for (const char of Arr.lastNonEmpty(lines)) {
    column = advance(column, char);
  }
  return `${String(lines.length)}:${String(column + COLUMNS_FROM_ONE)}`;
};

const messageOf = ({ code, subject }: Finding): string => {
  const { message } = CODES[code];
  if (Str.isEmpty(subject)) {
    return message;
  }
  return `${subject} ${message}`;
};

export const describeFinding =
  (source: string) =>
  (finding: Finding): string => {
    const { level, number } = CODES[finding.code];
    return `SC${String(number)}:${level}:${placeIn(source, finding.start)}: ${messageOf(finding)}`;
  };

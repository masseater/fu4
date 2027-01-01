import { String as Str } from "effect";

import { CODES } from "#/codes/index.ts";
import type { CodeName } from "#/codes/index.ts";

/** @hime5 fu4-bash-checks.findings.finding */
export interface Finding {
  readonly code: CodeName;
  readonly start: number;
  readonly line: number;
  readonly column: number;
  readonly subject: string;
}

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

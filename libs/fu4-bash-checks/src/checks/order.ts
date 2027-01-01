import { Array as Arr, Option, Order, Record as Rec, pipe } from "effect";

import { CODES } from "#/codes/index.ts";
import type { Finding } from "#/findings/index.ts";

/** @hime5 fu4-bash-checks.checks.first-rank */
const FIRST = 0;

/** @hime5 fu4-bash-checks.checks.code-order */
const ORDER = Rec.keys(CODES);

const rankOf = (finding: Finding): number =>
  pipe(
    ORDER,
    Arr.findFirstIndex((code) => code === finding.code),
    Option.getOrElse(() => FIRST),
  );

const byLine = Order.mapInput(Order.Number, (finding: Finding) => finding.line);

const byColumn = Order.mapInput(Order.Number, (finding: Finding) => finding.column);

const byCode = Order.mapInput(Order.Number, rankOf);

const byPosition = pipe(byLine, Order.combine(byColumn), Order.combine(byCode));

export const sortedFindings = (findings: readonly Finding[]): readonly Finding[] =>
  Arr.sort(findings, byPosition);

import { Array as Arr, pipe } from "effect";

import { verdictOf } from "#/cases/index.ts";

import { sameLines } from "./patterns.ts";

/** @hime5 fu4-upstream-cases.actionlint-output.outcome */
export interface OutputOutcome {
  readonly id: string;
  readonly want: readonly string[];
  readonly have: readonly string[];
}

/** @hime5 fu4-upstream-cases.actionlint-output.verdict */
interface OutputVerdict {
  readonly unexpected: readonly string[];
  readonly fixed: readonly string[];
}

const matchesLines = (outcome: OutputOutcome): boolean => sameLines(outcome.have)(outcome.want);

const report = (outcome: OutputOutcome): string =>
  Arr.join([outcome.id, "  want", ...outcome.want, "  have", ...outcome.have], "\n");

/** @internal */
export const outputVerdict =
  (known: readonly string[]) =>
  (outcomes: readonly OutputOutcome[]): OutputVerdict => {
    const ids = pipe(
      outcomes,
      Arr.map(({ id }) => id),
    );
    const { unexpected, fixed } = verdictOf(Arr.intersection(known, ids), matchesLines)(outcomes);
    return { unexpected: pipe(unexpected, Arr.map(report)), fixed };
  };

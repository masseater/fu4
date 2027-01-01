import { Array as Arr, String as Str, pipe } from "effect";

import { verdictOf } from "#/cases/index.ts";

import { sameLines } from "./patterns.ts";

/** @hime5 fu4-upstream-cases.actionlint-output.comment */
const COMMENT = " #";

/** @hime5 fu4-upstream-cases.actionlint-output.fields */
const FIELDS = " ";

/** @hime5 fu4-upstream-cases.actionlint-output.known-type */
interface Known {
  readonly id: string;
  readonly kind: string;
}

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

/** @hime5 fu4-upstream-cases.actionlint-output.recorded */
interface Recorded {
  readonly rules: readonly string[];
  readonly known: string;
}

const knownOf = (line: string): readonly Known[] => {
  const [entry] = Str.split(COMMENT)(line);
  const [id, kind = ""] = Str.split(FIELDS)(Str.trim(entry));
  if (Str.isEmpty(id)) {
    return [];
  }
  return [{ id, kind }];
};

const matchesLines = (outcome: OutputOutcome): boolean => sameLines(outcome.have)(outcome.want);

const report = (outcome: OutputOutcome): string =>
  Arr.join([outcome.id, "  want", ...outcome.want, "  have", ...outcome.have], "\n");

/** @internal */
export const outputVerdict =
  ({ rules, known }: Recorded) =>
  (outcomes: readonly OutputOutcome[]): OutputVerdict => {
    const ids = pipe(
      outcomes,
      Arr.map(({ id }) => id),
    );
    const listed = pipe(
      Str.split("\n")(known),
      Arr.flatMap(knownOf),
      Arr.filter(({ id }) => Arr.contains(ids, id)),
    );
    const { unexpected, fixed } = verdictOf(
      pipe(
        listed,
        Arr.map((entry) => entry.id),
      ),
      matchesLines,
    )(outcomes);
    const checked = pipe(
      listed,
      Arr.filter((entry) => Arr.contains(rules, entry.kind)),
      Arr.map((entry) => entry.id),
    );
    return {
      unexpected: pipe(unexpected, Arr.map(report)),
      fixed: Arr.intersection(checked, fixed),
    };
  };

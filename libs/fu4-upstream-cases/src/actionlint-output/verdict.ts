import { Array as Arr, String as Str, pipe } from "effect";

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

const differs = (outcome: OutputOutcome): boolean => !sameLines(outcome.have)(outcome.want);

const report = (outcome: OutputOutcome): string =>
  Arr.join([outcome.id, "  want", ...outcome.want, "  have", ...outcome.have], "\n");

const unexpectedOf = (
  failing: readonly OutputOutcome[],
  listed: readonly Known[],
): readonly string[] => {
  const ids = pipe(
    listed,
    Arr.map((entry) => entry.id),
  );
  return pipe(
    failing,
    Arr.filter((outcome) => !Arr.contains(ids, outcome.id)),
    Arr.map(report),
  );
};

const fixedOf =
  (
    rules: readonly string[],
    failing: readonly OutputOutcome[],
    checked: readonly OutputOutcome[],
  ) =>
  (listed: readonly Known[]): readonly string[] => {
    const failed = pipe(
      failing,
      Arr.map((outcome) => outcome.id),
    );
    const ids = pipe(
      checked,
      Arr.map((outcome) => outcome.id),
    );
    return pipe(
      listed,
      Arr.filter(
        (entry) =>
          Arr.contains(rules, entry.kind) &&
          Arr.contains(ids, entry.id) &&
          !Arr.contains(failed, entry.id),
      ),
      Arr.map((entry) => entry.id),
    );
  };

/** @internal */
export const outputVerdict =
  ({ rules, known }: Recorded) =>
  (outcomes: readonly OutputOutcome[]): OutputVerdict => {
    const listed = pipe(Str.split("\n")(known), Arr.flatMap(knownOf));
    const failing = pipe(outcomes, Arr.filter(differs));
    return {
      unexpected: unexpectedOf(failing, listed),
      fixed: fixedOf(rules, failing, outcomes)(listed),
    };
  };

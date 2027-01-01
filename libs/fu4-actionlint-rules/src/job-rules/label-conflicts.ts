import { quote } from "@r_masseater/fu4-rule-kit/text";
import { describePosition } from "@r_masseater/fu4-rule-kit/yaml";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Result } from "effect";

import { compatOf, overlaps } from "./runners.ts";
import type { Compat } from "./runners.ts";

/** @hime5 fu4-actionlint-rules.job-rules.seen */
interface Seen {
  readonly compat: Compat;
  readonly label: Text;
}

/** @hime5 fu4-actionlint-rules.job-rules.tracked */
interface Tracked {
  readonly seen: readonly Seen[];
  readonly findings: readonly Finding[];
}

const conflictWith =
  (seen: readonly Seen[]) =>
  ({ compat, label }: Seen): Result.Result<Seen, Finding> =>
    pipe(
      seen,
      Arr.findFirst((each) => !overlaps(each.compat)(compat)),
      Option.match({
        onNone: () => Result.succeed({ compat, label }),
        onSome: (found) =>
          Result.fail({
            at: label,
            message: `label ${quote(label.value)} conflicts with label ${quote(found.label.value)} defined at ${describePosition(found.label)}. note: to run your job on each workers, use matrix`,
          }),
      }),
    );

const seenOf = (label: Text): Option.Option<Seen> =>
  pipe(
    compatOf(label.value),
    Option.map((compat) => ({ compat, label })),
  );

const track = ({ seen, findings }: Tracked, labels: readonly Text[]): Tracked => {
  const judged = pipe(labels, Arr.map(seenOf), Arr.getSomes, Arr.map(conflictWith(seen)));
  return {
    seen: [...seen, ...Arr.getSuccesses(judged)],
    findings: [...findings, ...Arr.getFailures(judged)],
  };
};

export const conflictsIn = (groups: readonly (readonly Text[])[]): readonly Finding[] => {
  const nothing: Tracked = { seen: [], findings: [] };
  return Arr.reduce(groups, nothing, track).findings;
};

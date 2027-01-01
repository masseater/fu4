import { quote } from "@r_masseater/fu4-rule-kit/text";
import { describePosition } from "@r_masseater/fu4-rule-kit/yaml";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe } from "effect";

import { overlaps } from "./runners.ts";
import type { Compat } from "./runners.ts";

/** @hime5 fu4-actionlint-rules.job-rules.seen */
interface Seen {
  readonly compat: Compat;
  readonly label: Text;
}

const sameCompat =
  (left: Compat) =>
  (right: Compat): boolean =>
    left.length === right.length &&
    overlaps(left)(right) &&
    pipe(
      left,
      Arr.every((image) => Arr.contains(right, image)),
    );

/** @hime5 fu4-actionlint-rules.job-rules.tracker */
export interface Tracker {
  readonly conflictFree: (compat: Compat, label: Text) => boolean;
  readonly remember: (compat: Compat, label: Text) => void;
}

export const trackerOf = (fail: Fail): Tracker => {
  const seen: Seen[] = [];
  return {
    conflictFree: (compat, label): boolean => {
      const previous = pipe(
        seen,
        Arr.findFirst((each) => !overlaps(each.compat)(compat)),
      );
      for (const found of Option.toArray(previous)) {
        fail(
          label,
          `label ${quote(label.value)} conflicts with label ${quote(found.label.value)} defined at ${describePosition(found.label)}. note: to run your job on each workers, use matrix`,
        );
      }
      return Option.isNone(previous);
    },
    remember: (compat, label): void => {
      const known = pipe(
        seen,
        Arr.some((each) => sameCompat(each.compat)(compat)),
      );
      if (!known) {
        seen.push({ compat, label });
      }
    },
  };
};

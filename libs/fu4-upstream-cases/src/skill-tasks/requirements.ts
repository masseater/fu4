import { Array as Arr, pipe } from "effect";

/** @hime5 fu4-upstream-cases.skill-tasks.requirement */
export type Requirement = readonly [string, boolean];

export const failedOf = (requirements: readonly Requirement[]): readonly string[] =>
  pipe(
    requirements,
    Arr.filter(([, met]) => !met),
    Arr.map(([name]) => name),
  );

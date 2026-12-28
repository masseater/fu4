import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";

import { quote } from "#/text/index.ts";
import type { Step } from "#/workflow/job-types.ts";

import type { StepSyntax } from "./exec.ts";
import { foldEntries, keep } from "./fold.ts";
import { KEYS } from "./keys.ts";
import type { Section } from "./keys.ts";
import type { Entry } from "./mapping.ts";
import { unexpectedKey } from "./sequence.ts";
import type { Sink } from "./sink.ts";
import { stepHandlers } from "./step-fields.ts";
import type { StepState } from "./step-fields.ts";

/** @hime5 fu4-rules.control-steps.control */
export interface Control {
  readonly entry: Entry;
  readonly keys: Section;
}

export const parseControl = (sink: Sink, control: Control, entries: readonly Entry[]): Step => {
  const expected = KEYS[control.keys];
  const isKnown = ({ id }: Entry): boolean => Arr.contains(expected, id);
  for (const { key } of pipe(entries, Arr.filter(Predicate.not(isKnown)))) {
    unexpectedKey(sink)({
      key,
      section: `step with ${quote(control.entry.id)}`,
      expected,
    });
  }
  return foldEntries<StepState>({
    entries: pipe(entries, Arr.filter(isKnown)),
    initial: { step: {}, shape: "unknown" },
    handlers: stepHandlers(sink),
    unknown: keep,
  }).step;
};

/** @hime5 fu4-rules.control-steps.exec-keys */
const EXEC_KEYS = ["run", "uses"];

export const controlOf =
  (syntax: StepSyntax) =>
  (entries: readonly Entry[]): Option.Option<Control> =>
    pipe(
      entries,
      Option.liftPredicate(Arr.every(({ id }) => !Arr.contains(EXEC_KEYS, id))),
      Option.flatMap(
        Arr.findFirst((entry) =>
          pipe(
            Rec.get(syntax.keys.control, entry.id),
            Option.map((keys): Control => ({ entry, keys })),
          ),
        ),
      ),
    );

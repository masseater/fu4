import { quote } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Predicate, Record as Rec, pipe } from "effect";

import { KEYS, foldEntries, keep, unexpectedKey } from "#/documents/decoding/index.ts";
import type { Entry, Section, Sink } from "#/documents/decoding/index.ts";
import type { Step } from "#/workflow-tree/index.ts";

import type { StepSyntax } from "./exec.ts";
import { stepHandlers } from "./step-fields.ts";
import type { StepState } from "./step-fields.ts";

/** @hime5 fu4-workflow-model.steps.control */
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

/** @hime5 fu4-workflow-model.steps.exec-keys */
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

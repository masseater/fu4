import type { Place } from "@r_masseater/fu4-rule-kit/yamlpath";
import { Predicate } from "effect";

/** @hime5 fu4-workflow-model.decoding.sink */
export interface Sink {
  readonly error: (at: Place, message: string) => void;
}

export const reportMissing =
  (sink: Sink) =>
  (value: unknown, at: Place, message: string): void => {
    if (Predicate.isUndefined(value)) {
      sink.error(at, message);
    }
  };

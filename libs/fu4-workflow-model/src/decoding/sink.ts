import { Predicate } from "effect";

import type { Place } from "#/places/index.ts";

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

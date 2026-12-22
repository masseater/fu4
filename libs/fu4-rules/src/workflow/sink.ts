import { Predicate } from "effect";

import type { Position } from "#/fu4.ts";

/** @hime5 fu4-rules.sink.sink */
export interface Sink {
  readonly error: (at: Position, message: string) => void;
}

export const reportMissing =
  (sink: Sink) =>
  (value: unknown, at: Position, message: string): void => {
    if (Predicate.isUndefined(value)) {
      sink.error(at, message);
    }
  };

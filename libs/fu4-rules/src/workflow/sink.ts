import type { Position } from "@r_masseater/fu4";
import { Predicate } from "effect";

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

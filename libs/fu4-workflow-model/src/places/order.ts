import type { Position } from "@r_masseater/fu4-rule-kit/engine";

export const isBefore = (left: Position, right: Position): boolean =>
  left.line < right.line || (left.line === right.line && left.column < right.column);

import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, Order, pipe } from "effect";
import { array, constantFrom, nat, record } from "fast-check";

import { formatPlaceholders } from "./format-placeholders.ts";

/** @hime5 fu4-expression-checker.test.format-placeholders.runs */
const RUNS = 300;

/** @hime5 fu4-expression-checker.test.format-placeholders.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-expression-checker.test.format-placeholders.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-expression-checker.test.format-placeholders.holders */
const HOLDERS = "holders";

/** @hime5 fu4-expression-checker.test.format-placeholders.piece */
interface Piece {
  readonly kind: "holder" | "opening" | "closing" | "named" | "empty" | "digits" | "text";
  readonly index: number;
}

const written = ({ kind, index }: Piece): string => {
  const digits = String(index);
  const texts: Readonly<Record<Piece["kind"], string>> = {
    holder: `{${digits}}`,
    opening: "{{",
    closing: "}}",
    named: `{x${digits}}`,
    empty: "{}",
    digits,
    text: " あ ",
  };
  return texts[kind];
};

const holdersIn = (pieces: readonly Piece[]): readonly number[] => {
  const indexes = pipe(
    pieces,
    Arr.filter(({ kind }) => kind === "holder"),
    Arr.map(({ index }) => index),
  );
  return Arr.sort(Arr.dedupe(indexes), Order.Number);
};

/** @hime5 fu4-expression-checker.test.format-placeholders.piece-arbitrary */
const piece = record({
  kind: constantFrom<Piece["kind"][]>(
    "holder",
    "opening",
    "closing",
    "named",
    "empty",
    "digits",
    "text",
  ),
  index: nat({ max: 12 }),
});

oracleProperty<readonly Piece[], readonly Observation[]>({
  id: "fu4-rules.expression.format-placeholders",
  owns: ["src/checker/format-placeholders.ts#formatPlaceholders"],
  law: {
    statement:
      "formatPlaceholders gives the index of every placeholder written as digits in single braces. A doubled brace is an escaped brace, and braces around nothing or around other text are no placeholder.",
    authority:
      "https://docs.github.com/en/actions/reference/workflows-and-actions/expressions#format",
    limits: "A brace is either part of a pair around one piece or doubled.",
  },
  histories: {
    arbitrary: array(piece, { maxLength: 8 }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (pieces) => [{ checkpoint: HOLDERS, value: holdersIn(pieces) }],
  driver: (pieces, observe) => {
    const format = pipe(pieces, Arr.map(written), Arr.join(""));
    observe(HOLDERS, Arr.sort(formatPlaceholders(format), Order.Number));
  },
  check: (_pieces, observations, expected) =>
    differs(HOLDERS, "numbered placeholders", observations, expected) ?? pass,
});

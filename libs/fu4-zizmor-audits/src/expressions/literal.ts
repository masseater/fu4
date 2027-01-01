import type { Literal } from "@r_masseater/fu4-expression-tree/model";
import { Match } from "effect";

export const literalText: (literal: Literal) => string = Match.type<Literal>().pipe(
  Match.discriminatorsExhaustive("kind")({
    string: (literal) => literal.value,
    null: () => "null",
    number: (literal) => String(literal.value),
    boolean: (literal) => String(literal.value),
  }),
);

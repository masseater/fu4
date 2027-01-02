import contexts from "@r_masseater/fu4-github-data/github/contexts.json" with { type: "json" };
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { BOOL_EXPR, NUMBER_EXPR, STRING_EXPR, loose, mapOf, strict } from "#/value-types/index.ts";
import type { ExprType } from "#/value-types/index.ts";

/** @hime5 fu4-expression-checker.checker.doc */
type Doc = string | { readonly [key: string]: Doc };

/** @hime5 fu4-expression-checker.checker.documented */
const DOCUMENTED: Readonly<Record<string, Doc>> = contexts;

/** @hime5 fu4-expression-checker.checker.placeholder-prefix */
const PLACEHOLDER = "<";

/** @hime5 fu4-expression-checker.checker.scalar-types */
const SCALARS: Readonly<Record<string, ExprType>> = {
  string: STRING_EXPR,
  number: NUMBER_EXPR,
  boolean: BOOL_EXPR,
};

const typeOf = (doc: Doc): ExprType => {
  if (typeof doc === "string") {
    return Option.getOrElse(Rec.get(SCALARS, doc), () => loose());
  }
  return pipe(
    Rec.toEntries(doc),
    Arr.findFirst(([key]) => Str.startsWith(PLACEHOLDER)(key)),
    Option.match({
      onNone: () =>
        strict(
          pipe(
            Rec.toEntries(doc),
            Arr.map(([key, prop]): [string, ExprType] => [Str.toLowerCase(key), typeOf(prop)]),
            Rec.fromEntries,
          ),
        ),
      onSome: ([, elem]) => mapOf(typeOf(elem)),
    }),
  );
};

export const documented = (name: string): ExprType =>
  pipe(Rec.get(DOCUMENTED, name), Option.match({ onNone: () => strict(), onSome: typeOf }));

import { computedIndices, constevalSubexprs } from "@r_masseater/fu4-expression-tree/contexts";
import { consteval, display } from "@r_masseater/fu4-expression-tree/evaluation";
import type { Evaluation, Origin, Spanned } from "@r_masseater/fu4-expression-tree/model";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { ParsedFenced } from "#/expressions/index.ts";
import { PERSONA } from "#/findings/index.ts";
import type { Edit, Fixer, Persona } from "#/findings/index.ts";
import { locateWithin, subfeatureOf } from "#/subfeature/index.ts";

/** @hime5 fu4-zizmor-audits.obfuscation.annotation */
export type Annotation = readonly [string, Origin, Persona];

/** @hime5 fu4-zizmor-audits.obfuscation.template-open */
const TEMPLATE_OPEN = "${{";

/** @hime5 fu4-zizmor-audits.obfuscation.control-character */
const CONTROL_CHARACTER = /\p{Cc}/u;

const isWritable = (text: string): boolean =>
  !Str.includes(TEMPLATE_OPEN)(text) && !CONTROL_CHARACTER.test(text);

const replaceable = (evaluation: Evaluation): boolean =>
  evaluation.type !== "array" &&
  evaluation.type !== "object" &&
  (evaluation.type !== "string" || isWritable(evaluation.value));

const reducible = (spanned: Spanned): readonly Annotation[] =>
  pipe(
    constevalSubexprs(spanned),
    Arr.filter(([, evaluation]) => replaceable(evaluation)),
    Arr.map(([subexpr]): Annotation => [
      "can be reduced to a constant",
      subexpr.origin,
      PERSONA.regular,
    ]),
  );

const wholeAnnotations = (spanned: Spanned): readonly Annotation[] => {
  if (Option.exists(consteval(spanned.expr), replaceable)) {
    return [["can be replaced by its static evaluation", spanned.origin, PERSONA.regular]];
  }
  return reducible(spanned);
};

export const exprAnnotations = (spanned: Spanned): readonly Annotation[] => [
  ...wholeAnnotations(spanned),
  ...Arr.map(computedIndices(spanned), (index): Annotation => [
    "index expression is computed",
    index.origin,
    PERSONA.pedantic,
  ]),
];

/** @hime5 fu4-zizmor-audits.obfuscation.next */
const NEXT = 1;

/** @hime5 fu4-zizmor-audits.obfuscation.plain-text */
const PLAIN_TEXT = /^[a-z][\w./-]*$/iu;

/** @hime5 fu4-zizmor-audits.obfuscation.yaml-word */
const YAML_WORD = /^(?:null|true|false)$/iu;

/** @hime5 fu4-zizmor-audits.obfuscation.quotable-text */
const QUOTABLE_TEXT = /^[^'"\\\r\n]*$/u;

const plainText = (evaluation: Evaluation): Option.Option<string> =>
  pipe(
    Option.some(display(evaluation)),
    Option.filter((text) => PLAIN_TEXT.test(text)),
    Option.filter((text) => evaluation.type === "boolean" || !YAML_WORD.test(text)),
  );

const literalText = (evaluation: Evaluation): Option.Option<string> => {
  if (evaluation.type === "null") {
    return Option.some("null");
  }
  if (evaluation.type === "string") {
    return pipe(
      Option.some(evaluation.value),
      Option.filter((text) => QUOTABLE_TEXT.test(text)),
      Option.map((text) => `'${text}'`),
    );
  }
  return pipe(
    Option.some(display(evaluation)),
    Option.filter(() => evaluation.type !== "number" || Number.isFinite(evaluation.value)),
  );
};

const subexpressionEdit =
  (text: string, span: ParsedFenced) =>
  ([{ origin }, evaluation]: readonly [Spanned, Evaluation]): Option.Option<Edit> => {
    const target = subfeatureOf(span.start + origin.start)(origin.raw);
    return pipe(
      Option.all([locateWithin(target)(text), literalText(evaluation)]),
      Option.map(([{ start, end }, literal]) => ({ start, end, text: literal })),
      Option.filter(({ end }) => end <= span.end),
    );
  };

const joined =
  (text: string) =>
  (edits: readonly Edit[]): Option.Option<Edit> =>
    pipe(
      Option.all([Arr.head(edits), Arr.last(edits)]),
      Option.filter(() =>
        pipe(
          Arr.zip(edits, Arr.drop(edits, NEXT)),
          Arr.every(([before, after]) => before.end <= after.start),
        ),
      ),
      Option.map(([first, last]) => {
        let at = first.start;
        let written = "";
        for (const edit of edits) {
          written += `${Str.slice(at, edit.start)(text)}${edit.text}`;
          at = edit.end;
        }
        return { start: first.start, end: last.end, text: written };
      }),
    );

export const constantFix =
  (span: ParsedFenced): Fixer =>
  ({ text }) =>
    pipe(
      consteval(span.parsed.expr),
      Option.filter(replaceable),
      Option.match({
        onSome: (evaluation) =>
          Option.map(plainText(evaluation), (written) => ({
            start: span.start,
            end: span.end,
            text: written,
          })),
        onNone: () =>
          pipe(
            constevalSubexprs(span.parsed),
            Arr.filter(([, evaluation]) => replaceable(evaluation)),
            Arr.map(subexpressionEdit(text, span)),
            Arr.flatMap(Option.toArray),
            joined(text),
          ),
      }),
    );

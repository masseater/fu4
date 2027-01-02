import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Evaluation } from "#/nodes/index.ts";

import { display } from "./evaluation.ts";

/** @hime5 fu4-expression-tree.evaluation.template */
interface Template {
  readonly text: string;
  readonly args: readonly Evaluation[];
}

/** @hime5 fu4-expression-tree.evaluation.step */
interface Step {
  readonly text: string;
  readonly next: number;
}

/** @hime5 fu4-expression-tree.evaluation.start */
const START = 0;

/** @hime5 fu4-expression-tree.evaluation.brace-width */
const BRACE_WIDTH = 1;

/** @hime5 fu4-expression-tree.evaluation.format-string */
const FORMAT_STRING = 1;

/** @hime5 fu4-expression-tree.evaluation.doubled-brace */
const DOUBLED_BRACE = 2;

/** @hime5 fu4-expression-tree.evaluation.brace */
const BRACE = /[{}]/u;

/** @hime5 fu4-expression-tree.evaluation.digits */
const DIGITS = /^\d+/u;

/** @hime5 fu4-expression-tree.evaluation.escapes */
const ESCAPES = new Set(["{{", "}}"]);

const after =
  (from: number) =>
  (found: Option.Option<number>): Option.Option<number> =>
    pipe(
      found,
      Option.map((at) => at + from),
    );

const nextBrace =
  (text: string) =>
  (from: number): Option.Option<number> =>
    pipe(Str.slice(from)(text), Str.search(BRACE), after(from));

const closeAfter =
  (text: string) =>
  (open: number): Option.Option<number> =>
    pipe(Str.slice(open + BRACE_WIDTH)(text), Str.indexOf("}"), after(open + BRACE_WIDTH));

const escaped =
  (text: string) =>
  (at: number): Option.Option<Step> =>
    pipe(
      Option.liftPredicate(Str.slice(at, at + DOUBLED_BRACE)(text), (pair) => ESCAPES.has(pair)),
      Option.map((pair) => ({ text: Str.slice(BRACE_WIDTH)(pair), next: at + DOUBLED_BRACE })),
    );

const argumentAt =
  (template: Template) =>
  (open: number): Option.Option<Step> =>
    Option.gen(function* parse() {
      const close = yield* Option.filter(
        closeAfter(template.text)(open),
        (at) => at > open + BRACE_WIDTH,
      );
      const [digits] = yield* Option.fromNullishOr(
        DIGITS.exec(Str.slice(open + BRACE_WIDTH)(template.text)),
      );
      const value = yield* Arr.get(template.args, Number(digits) + FORMAT_STRING);
      return { text: display(value), next: close + BRACE_WIDTH };
    });

const stepAt =
  (template: Template) =>
  (brace: number): Option.Option<Step> => {
    const escape = escaped(template.text)(brace);
    if (Str.startsWith("}", brace)(template.text)) {
      return escape;
    }
    return Option.orElse(escape, () => argumentAt(template)(brace));
  };

const formatFrom =
  (template: Template) =>
  (from: number, done: string): Option.Option<string> => {
    const brace = nextBrace(template.text)(from);
    if (Option.isNone(brace)) {
      return Option.some(done + Str.slice(from)(template.text));
    }
    const before = done + Str.slice(from, brace.value)(template.text);
    return pipe(
      stepAt(template)(brace.value),
      Option.flatMap((step) => formatFrom(template)(step.next, before + step.text)),
    );
  };

export const formatTemplate = (args: readonly Evaluation[]): Option.Option<string> =>
  Option.flatMap(Arr.head(args), (first) => formatFrom({ text: display(first), args })(START, ""));

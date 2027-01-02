import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { groupsOf } from "@r_masseater/quinvaro";
import { Option, pipe } from "effect";

/** @hime5 fu4-zizmor-documents.decoding.numeric-tags */
const NUMERIC = new Set(["!!int", "!!float"]);

/** @hime5 fu4-zizmor-documents.decoding.textual-tags */
const TEXTUAL = new Set(["!!str", "!!timestamp", "!!merge", "!!binary"]);

/** @hime5 fu4-zizmor-documents.decoding.zero-led-digits */
const ZERO_LED = /^[+-]?0\d+$/u;

/** @hime5 fu4-zizmor-documents.decoding.decimal-literal */
const DECIMAL_LITERAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/u;

/** @hime5 fu4-zizmor-documents.decoding.based */
const BASED = /^(?<sign>[+-]?)(?<digits>0x[\da-fA-F]+|0o[0-7]+|0b[01]+)$/u;

/** @hime5 fu4-zizmor-documents.decoding.infinite */
const INFINITE = /^(?<sign>[+-]?)\.(?:inf|Inf|INF)$/u;

/** @hime5 fu4-zizmor-documents.decoding.not-a-number */
const NOT_A_NUMBER = /^\.(?:nan|NaN|NAN)$/u;

const decimal = (text: string): Option.Option<number> =>
  pipe(
    Option.liftPredicate(text, (each) => DECIMAL_LITERAL.test(each) && !ZERO_LED.test(each)),
    Option.map(Number),
    Option.filter(Number.isFinite),
  );

const signed =
  (pattern: RegExp, magnitude: (digits: string) => number) =>
  (text: string): Option.Option<number> =>
    pipe(
      groupsOf(pattern)(text),
      Option.map(({ sign, digits = "" }) => {
        const value = magnitude(digits);
        if (sign === "-") {
          return -value;
        }
        return value;
      }),
    );

const based = signed(BASED, Number);

const infinite = signed(INFINITE, () => Number.POSITIVE_INFINITY);

const notANumber = (text: string): Option.Option<number> =>
  pipe(
    Option.liftPredicate(text, (each) => NOT_A_NUMBER.test(each)),
    Option.map(() => Number.NaN),
  );

export const numberIn = (text: string): Option.Option<number> =>
  Option.firstSomeOf([decimal(text), based(text), infinite(text), notANumber(text)]);

export const numberOf = (node: YamlNode): Option.Option<number> =>
  pipe(
    Option.liftPredicate(node, ({ kind, tag }) => kind === YAML_KIND.scalar && NUMERIC.has(tag)),
    Option.flatMap(({ value }) => numberIn(value)),
  );

export const isString = (node: YamlNode): boolean =>
  node.kind === YAML_KIND.scalar &&
  (TEXTUAL.has(node.tag) || (NUMERIC.has(node.tag) && Option.isNone(numberOf(node))));

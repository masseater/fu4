import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import { quote, quotes } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Option, Predicate, pipe } from "effect";

import { isExpressionAssigned } from "#/expression-text/index.ts";
import { atoi, goFloat, parseGoFloat } from "#/go-numbers/index.ts";
import { textOf } from "#/places/index.ts";
import type { Text } from "#/places/index.ts";
import { CACHE_MODES } from "#/workflow-tree/index.ts";
import type { BoolOrExpression, NumberOrExpression } from "#/workflow-tree/index.ts";

import type { Sink } from "./sink.ts";

/** @hime5 fu4-workflow-model.decoding.unknown-until-run */
const UNKNOWN_UNTIL_RUN = 0;

/** @hime5 fu4-workflow-model.decoding.positive-above */
const POSITIVE_ABOVE = 0;

/** @hime5 fu4-workflow-model.decoding.float-tags */
const FLOAT_TAGS = new Set(["!!float", "!!int", "!!str"]);

const nodeShape = (node: YamlNode): string => `${node.kind} node with ${quote(node.tag)} tag`;

const emptyText = (node: YamlNode): Text => ({
  value: "",
  quoted: false,
  line: node.line,
  column: node.column,
});

const isScalar =
  (sink: Sink) =>
  (node: YamlNode): boolean => {
    if (node.kind !== YAML_KIND.scalar) {
      sink.error(node, `expected scalar node for string value but found ${nodeShape(node)}`);
      return false;
    }
    return true;
  };

export const checkString =
  (sink: Sink) =>
  (node: YamlNode): boolean => {
    if (!isScalar(sink)(node)) {
      return false;
    }
    if (node.value === "") {
      sink.error(node, "string should not be empty");
      return false;
    }
    return true;
  };

const textWhen =
  (check: (sink: Sink) => (node: YamlNode) => boolean) =>
  (sink: Sink) =>
  (node: YamlNode): Text => {
    if (!check(sink)(node)) {
      return emptyText(node);
    }
    return textOf(node);
  };

export const parseString = textWhen(checkString);

export const parseEmptyableString = textWhen(isScalar);

export const checkCacheMode =
  (sink: Sink) =>
  (node: YamlNode): void => {
    if (checkString(sink)(node) && !Arr.contains(CACHE_MODES, node.value)) {
      sink.error(
        node,
        `${quote(node.value)} is invalid as cache mode. available values are ${quotes(CACHE_MODES)}`,
      );
    }
  };

export const parseExpression =
  (sink: Sink) =>
  (node: YamlNode, expecting: string): Option.Option<Text> => {
    if (!isExpressionAssigned(node.value)) {
      sink.error(
        node,
        `expecting a single \${{...}} expression or ${expecting}, but found plain text node`,
      );
      return Option.none();
    }
    return Option.some(textOf(node));
  };

export const mayParseExpression = (node: YamlNode): Option.Option<Text> =>
  pipe(
    Option.liftPredicate(
      node,
      (value) => value.tag === "!!str" && isExpressionAssigned(value.value),
    ),
    Option.map(textOf),
  );

export const parseBool =
  (sink: Sink) =>
  (node: YamlNode): Option.Option<BoolOrExpression> => {
    if (node.kind !== YAML_KIND.scalar || (node.tag !== "!!bool" && node.tag !== "!!str")) {
      sink.error(node, `expected bool value but found ${nodeShape(node)}`);
      return Option.none();
    }
    const at = { line: node.line, column: node.column };
    if (node.tag === "!!str") {
      const expression = parseExpression(sink)(node, 'boolean literal "true" or "false"');
      return Option.some({ ...at, value: false, ...optional("expression")(expression) });
    }
    return Option.some({ ...at, value: node.value === "true" });
  };

const fromExpression = (expression: Option.Option<Text>): Option.Option<NumberOrExpression> =>
  pipe(
    expression,
    Option.map((text): NumberOrExpression => ({ value: UNKNOWN_UNTIL_RUN, expression: text })),
  );

const integerLiteral =
  (sink: Sink) =>
  (node: YamlNode): Option.Option<NumberOrExpression> => {
    const parsed = atoi(node.value);
    if (typeof parsed === "string") {
      const shown = quote(node.value);
      sink.error(
        node,
        `invalid integer value: ${shown}: strconv.Atoi: parsing ${shown}: ${parsed}`,
      );
      return Option.none();
    }
    return Option.some({ value: parsed });
  };

export const parseInteger =
  (sink: Sink) =>
  (node: YamlNode): Option.Option<NumberOrExpression> => {
    if (node.kind !== YAML_KIND.scalar || (node.tag !== "!!int" && node.tag !== "!!str")) {
      sink.error(node, `expected scalar node for integer value but found ${nodeShape(node)}`);
      return Option.none();
    }
    if (node.tag === "!!str") {
      return fromExpression(parseExpression(sink)(node, "integer literal"));
    }
    return integerLiteral(sink)(node);
  };

export const parseNumber =
  (sink: Sink) =>
  (node: YamlNode): Option.Option<NumberOrExpression> => {
    if (node.kind !== YAML_KIND.scalar || !FLOAT_TAGS.has(node.tag)) {
      sink.error(node, `expected scalar node for float value but found ${nodeShape(node)}`);
      return Option.none();
    }
    if (node.tag === "!!str") {
      return fromExpression(parseExpression(sink)(node, "float number literal"));
    }
    const parsed = pipe(
      parseGoFloat(node.value),
      Option.filter((value) => !Number.isNaN(value)),
    );
    if (Option.isNone(parsed)) {
      const shown = quote(node.value);
      sink.error(
        node,
        `invalid float value: ${shown}: strconv.ParseFloat: parsing ${shown}: invalid syntax`,
      );
    }
    return pipe(
      parsed,
      Option.map((value): NumberOrExpression => ({ value })),
    );
  };

export const parseTimeoutMinutes =
  (sink: Sink) =>
  (node: YamlNode): Option.Option<NumberOrExpression> => {
    const parsed = parseNumber(sink)(node);
    if (
      Option.isSome(parsed) &&
      Predicate.isUndefined(parsed.value.expression) &&
      parsed.value.value <= POSITIVE_ABOVE
    ) {
      sink.error(
        node,
        `value at "timeout-minutes" must be greater than zero: ${goFloat(parsed.value.value)}`,
      );
    }
    return parsed;
  };

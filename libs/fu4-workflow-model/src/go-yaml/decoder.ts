import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlKind, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { codePoints } from "@r_masseater/fu4-rule-kit/text";
import { isNull, valueAt } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { textOf } from "#/places/index.ts";

/** @hime5 fu4-workflow-model.go-yaml.complain */
export type Complain = (message: string) => void;

/** @hime5 fu4-workflow-model.go-yaml.shown-characters */
const SHOWN = 10;

/** @hime5 fu4-workflow-model.go-yaml.yaml11-true-words */
const TRUE = new Set(["y", "Y", "yes", "Yes", "YES", "on", "On", "ON"]);

/** @hime5 fu4-workflow-model.go-yaml.yaml11-false-words */
const FALSE = new Set(["n", "N", "no", "No", "NO", "off", "Off", "OFF"]);

/** @hime5 fu4-workflow-model.go-yaml.tagged-true-spellings */
const TRUE_TAGGED = new Set(["true", "True", "TRUE"]);

/** @hime5 fu4-workflow-model.go-yaml.kind-tags */
const TAGS: Readonly<Record<YamlKind, string>> = {
  mapping: "!!map",
  sequence: "!!seq",
  scalar: "",
  alias: "",
};

const tagOf = (node: YamlNode): string => {
  if (node.kind === YAML_KIND.mapping || node.kind === YAML_KIND.sequence) {
    return TAGS[node.kind];
  }
  return node.tag;
};

const shown = (node: YamlNode): string => {
  if (node.kind !== YAML_KIND.scalar) {
    return tagOf(node);
  }
  const chars = codePoints(node.value);
  const head = Arr.join(Arr.take(chars, SHOWN), "");
  if (chars.length > SHOWN) {
    return `${node.tag} \`${head} ...\``;
  }
  return `${node.tag} \`${head}\``;
};

const reporter =
  <Detail extends string>(describe: (node: YamlNode, detail: Detail) => string) =>
  (complain: Complain) =>
  (node: YamlNode, detail: Detail): void => {
    complain(`line ${String(node.line)}: ${describe(node, detail)}`);
  };

export const custom = reporter((_node, message) => message);

/** @hime5 fu4-workflow-model.go-yaml.unmarshal-target */
type UnmarshalTarget =
  | "string"
  | "bool"
  | "int"
  | "float64"
  | "[]interface {}"
  | "map[string]interface {}"
  | "actionlint.metadata"
  | "actionlint.actionInputMetadata"
  | "actionlint.ActionMetadata"
  | "actionlint.ActionMetadataRuns"
  | "actionlint.ActionMetadataBranding"
  | "actionlint.ReusableWorkflowMetadata"
  | "actionlint.ReusableWorkflowMetadataSecret";

export const typeError = reporter<UnmarshalTarget>(
  (node, target) => `cannot unmarshal ${shown(node)} into ${target}`,
);

export const decodeString =
  (complain: Complain) =>
  (node: YamlNode): string => {
    if (node.kind !== YAML_KIND.scalar) {
      typeError(complain)(node, "string");
      return "";
    }
    if (isNull(node)) {
      return "";
    }
    return node.value;
  };

export const decodeOptionalString =
  (complain: Complain) =>
  (node: YamlNode): Option.Option<string> =>
    pipe(
      Option.liftPredicate(node, (found) => !isNull(found)),
      Option.map(decodeString(complain)),
    );

const scalarBoolean = (node: YamlNode): Option.Option<boolean> => {
  if (isNull(node)) {
    return Option.some(false);
  }
  if (node.tag === "!!bool") {
    return Option.some(TRUE_TAGGED.has(node.value));
  }
  if (textOf(node).quoted) {
    return Option.none();
  }
  if (TRUE.has(node.value)) {
    return Option.some(true);
  }
  return Option.liftPredicate(false, () => FALSE.has(node.value));
};

export const decodeBoolean =
  (complain: Complain) =>
  (node: YamlNode): boolean => {
    const found = pipe(
      Option.liftPredicate(node, (each) => each.kind === YAML_KIND.scalar),
      Option.flatMap(scalarBoolean),
    );
    if (Option.isNone(found)) {
      typeError(complain)(node, "bool");
      return false;
    }
    return found.value;
  };

export const flagAt =
  (complain: Complain) =>
  (key: string) =>
  (node: YamlNode): boolean =>
    Option.exists(valueAt(key)(node), decodeBoolean(complain));

export const isPresent =
  (complain: Complain) =>
  (node: YamlNode, kind: YamlKind, target: UnmarshalTarget): boolean => {
    if (isNull(node)) {
      return false;
    }
    if (node.kind !== kind) {
      typeError(complain)(node, target);
      return false;
    }
    return true;
  };

export const isMappingOrError =
  (complain: Complain) =>
  (node: YamlNode, where: string): boolean => {
    if (node.kind === YAML_KIND.mapping) {
      return true;
    }
    custom(complain)(
      node,
      `yaml: ${where} must be mapping node but ${node.kind} node was found at line:${String(node.line)}, col:${String(node.column)}`,
    );
    return false;
  };

export const lowerKey = (node: YamlNode): string => Str.toLowerCase(node.value);

export const allOrNone =
  (complain: Complain) =>
  <Value>(decode: (complain: Complain) => Value): Option.Option<Value> => {
    let failed = false;
    const value = decode((message) => {
      failed = true;
      complain(message);
    });
    return Option.liftPredicate(value, () => !failed);
  };

export const section =
  (node: YamlNode) =>
  <Value>(key: string, decode: (value: YamlNode) => Value, fallback: Value): Value =>
    Option.match(valueAt(key)(node), { onNone: () => fallback, onSome: decode });

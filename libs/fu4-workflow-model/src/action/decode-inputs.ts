import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import {
  allOrNone,
  custom,
  decodeString,
  flagAt,
  isMappingOrError,
  isNull,
  keysOf,
  lowerKey,
  pairsOf,
  typeError,
  valueAt,
} from "@r_masseater/fu4-rule-kit/yaml";
import type { Pair, Sink } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import type { ActionInput } from "./types.ts";

/** @hime5 fu4-workflow-model.action.inputs */
export type Inputs = Readonly<Record<string, ActionInput>>;

/** @hime5 fu4-workflow-model.action.fields */
interface Fields {
  readonly required: boolean;
  readonly defaulted: boolean;
  readonly message: string;
}

/** @hime5 fu4-workflow-model.action.known-keys */
const KNOWN_KEYS: readonly string[] = ["description", "required", "default"];

/** @hime5 fu4-workflow-model.action.deprecation-key */
const DEPRECATION = "deprecationMessage";

const defaulted = (sink: Sink, node: YamlNode): boolean => {
  if (node.kind !== YAML_KIND.scalar) {
    typeError(sink)(node, "string");
  }
  return !isNull(node);
};

const fieldsOf = (sink: Sink, node: YamlNode): Fields => ({
  required: flagAt(sink)("required")(node),
  defaulted: Option.exists(valueAt("default")(node), (value) => defaulted(sink, value)),
  message: Option.match(valueAt(DEPRECATION)(node), {
    onNone: () => "",
    onSome: decodeString(sink),
  }),
});

const fieldsFor = (sink: Sink, node: YamlNode): Option.Option<Fields> => {
  if (isNull(node)) {
    return Option.some({ required: false, defaulted: false, message: "" });
  }
  if (node.kind !== YAML_KIND.mapping) {
    typeError(sink)(node, "actionlint.actionInputMetadata");
    return Option.none();
  }
  return allOrNone(sink)((local) => fieldsOf(local, node));
};

const unexpectedOf = (name: string, node: YamlNode): Option.Option<string> =>
  pipe(
    keysOf(node),
    Arr.filter((key) => key !== DEPRECATION && !Arr.contains(KNOWN_KEYS, key)),
    Arr.last,
    Option.map((key) => `unexpected key ${quote(key)} for definition of input ${quote(name)}`),
  );

const inputOf = (name: string, node: YamlNode, fields: Fields): ActionInput => ({
  name,
  required: fields.required && !fields.defaulted,
  deprecated: Arr.contains(keysOf(node), DEPRECATION),
  deprecationMessage: Str.trim(fields.message),
});

/** @hime5 fu4-workflow-model.action.progress */
interface Progress {
  readonly inputs: Inputs;
  readonly unexpected: Option.Option<string>;
  readonly done: boolean;
}

/** @hime5 fu4-workflow-model.action.initial-progress */
const INITIAL: Progress = { inputs: {}, unexpected: Option.none(), done: false };

const advance =
  (sink: Sink, node: YamlNode) =>
  (progress: Progress, pair: Pair): Progress => {
    const fields = fieldsFor(sink, pair.value);
    if (Option.isNone(fields)) {
      return { ...progress, done: true };
    }
    const id = lowerKey(pair.key);
    if (Rec.has(progress.inputs, id)) {
      custom(sink)(node, `input ${quote(pair.key.value)} is duplicated`);
      return { ...progress, done: true };
    }
    const previous = progress.unexpected;
    return {
      inputs: Rec.set(progress.inputs, id, inputOf(pair.key.value, pair.value, fields.value)),
      unexpected: Option.orElse(unexpectedOf(pair.key.value, pair.value), () => previous),
      done: false,
    };
  };

const progressOf = (sink: Sink, node: YamlNode): Progress => {
  const advanceWith = advance(sink, node);
  let progress = INITIAL;
  for (const pair of pairsOf(node)) {
    if (!progress.done) {
      progress = advanceWith(progress, pair);
    }
  }
  return progress;
};

export const decodeInputs =
  (sink: Sink) =>
  (node: YamlNode): Inputs => {
    if (isNull(node) || !isMappingOrError(sink)(node, "inputs")) {
      return {};
    }
    const progress = progressOf(sink, node);
    const unexpected = pipe(
      progress.unexpected,
      Option.filter(() => !progress.done),
    );
    for (const message of Option.toArray(unexpected)) {
      custom(sink)(node, message);
    }
    return progress.inputs;
  };

export const decodeOutputs =
  (sink: Sink) =>
  (node: YamlNode): Readonly<Record<string, string>> => {
    let outputs: Readonly<Record<string, string>> = {};
    if (isNull(node) || !isMappingOrError(sink)(node, "outputs")) {
      return outputs;
    }
    for (const { key } of pairsOf(node)) {
      if (Rec.has(outputs, lowerKey(key))) {
        custom(sink)(node, `output ${quote(key.value)} is duplicated`);
        return outputs;
      }
      outputs = Rec.set(outputs, lowerKey(key), key.value);
    }
    return outputs;
  };

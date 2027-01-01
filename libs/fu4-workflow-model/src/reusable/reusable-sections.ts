import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { isNull, pairsOf, valueAt } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import {
  allOrNone,
  decodeBoolean,
  decodeOptionalString,
  decodeString,
  flagAt,
  isMappingOrError,
  isPresent,
  lowerKey,
  typeError,
} from "#/go-yaml/index.ts";
import type { Complain } from "#/go-yaml/index.ts";
import { DISPATCH_INPUT_TYPE } from "#/model/index.ts";

import { CALL_INPUT_KIND } from "./reusable-model.ts";
import type { CallInput, CallInputKind, CallSecret } from "./reusable-model.ts";

/** @hime5 fu4-workflow-model.reusable.inputs */
export type Inputs = Readonly<Record<string, CallInput>>;

/** @hime5 fu4-workflow-model.reusable.secrets */
export type Secrets = Readonly<Record<string, CallSecret>>;

const KINDS: Readonly<Record<string, CallInputKind>> = {
  [DISPATCH_INPUT_TYPE.boolean]: DISPATCH_INPUT_TYPE.boolean,
  [DISPATCH_INPUT_TYPE.number]: DISPATCH_INPUT_TYPE.number,
  [DISPATCH_INPUT_TYPE.string]: DISPATCH_INPUT_TYPE.string,
};

/** @hime5 fu4-workflow-model.reusable.fields */
interface Fields {
  readonly required: boolean;
  readonly defaulted: boolean;
  readonly type: string;
}

const fieldsOf = (complain: Complain, node: YamlNode): Fields => ({
  required: flagAt(complain)("required")(node),
  defaulted: Option.exists(valueAt("default")(node), (value) =>
    Option.isSome(decodeOptionalString(complain)(value)),
  ),
  type: Option.match(valueAt("type")(node), { onNone: () => "", onSome: decodeString(complain) }),
});

const inputOf =
  (complain: Complain) =>
  (name: string, node: YamlNode): Option.Option<CallInput> => {
    if (isNull(node)) {
      return Option.some({ name, required: false, kind: CALL_INPUT_KIND.any });
    }
    if (node.kind !== YAML_KIND.mapping) {
      typeError(complain)(node, "actionlint.metadata");
      return Option.none();
    }
    return pipe(
      allOrNone(complain)((local) => fieldsOf(local, node)),
      Option.map((found) => ({
        name,
        required: found.required && !found.defaulted,
        kind: Option.getOrElse(
          Rec.get(KINDS, found.type),
          (): CallInputKind => CALL_INPUT_KIND.any,
        ),
      })),
    );
  };

export const inputsOf =
  (complain: Complain) =>
  (node: YamlNode): Inputs => {
    let out: Inputs = {};
    if (isNull(node) || !isMappingOrError(complain)(node, "on.workflow_call.inputs")) {
      return out;
    }
    for (const { key, value } of pairsOf(node)) {
      const input = inputOf(complain)(key.value, value);
      if (Option.isNone(input)) {
        return out;
      }
      out = Rec.set(out, lowerKey(key), input.value);
    }
    return out;
  };

const secretRequired = (complain: Complain, node: YamlNode): Option.Option<boolean> => {
  if (!isPresent(complain)(node, YAML_KIND.mapping, "actionlint.ReusableWorkflowMetadataSecret")) {
    return Option.liftPredicate(false, () => isNull(node));
  }
  return allOrNone(complain)((local) => {
    let required = false;
    for (const { key, value } of pairsOf(node)) {
      if (key.value === "required") {
        required = decodeBoolean(local)(value);
      }
    }
    return required;
  });
};

export const secretsOf =
  (complain: Complain) =>
  (node: YamlNode): Secrets => {
    let out: Secrets = {};
    if (isNull(node) || !isMappingOrError(complain)(node, "on.workflow_call.secrets")) {
      return out;
    }
    for (const { key, value } of pairsOf(node)) {
      const required = secretRequired(complain, value);
      if (Option.isNone(required)) {
        return out;
      }
      out = Rec.set(out, lowerKey(key), { name: key.value, required: required.value });
    }
    return out;
  };

export const outputsOf =
  (complain: Complain) =>
  (node: YamlNode): Readonly<Record<string, string>> => {
    if (isNull(node) || !isMappingOrError(complain)(node, "on.workflow_call.outputs")) {
      return {};
    }
    return Rec.fromEntries(
      pipe(
        pairsOf(node),
        Arr.map(({ key }) => [lowerKey(key), key.value] as const),
      ),
    );
  };

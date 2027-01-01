import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Source, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { pairsOf, valueAt } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { isPresent, readYaml } from "#/go-yaml/index.ts";
import type { Complain } from "#/go-yaml/index.ts";

import { EMPTY_METADATA } from "./reusable-model.ts";
import type { ReusableMetadata } from "./reusable-model.ts";
import { inputsOf, outputsOf, secretsOf } from "./reusable-sections.ts";

const isCall = (node: YamlNode): boolean => Str.toLowerCase(node.value) === EVENT.workflow_call;

const metadataOf = (complain: Complain, node: YamlNode): ReusableMetadata => {
  if (!isPresent(complain)(node, YAML_KIND.mapping, "actionlint.ReusableWorkflowMetadata")) {
    return EMPTY_METADATA;
  }
  const section = (key: string): Option.Option<YamlNode> => valueAt(key)(node);
  return {
    inputs: pipe(
      section("inputs"),
      Option.map(inputsOf(complain)),
      Option.getOrElse(() => ({})),
    ),
    outputs: pipe(
      section("outputs"),
      Option.map(outputsOf(complain)),
      Option.getOrElse(() => ({})),
    ),
    secrets: pipe(
      section("secrets"),
      Option.map(secretsOf(complain)),
      Option.getOrElse(() => ({})),
    ),
  };
};

const decodeCall = (node: YamlNode): Result.Result<ReusableMetadata, string> => {
  const errors: string[] = [];
  const metadata = metadataOf((message) => {
    errors.push(message);
  }, node);
  if (Arr.isReadonlyArrayEmpty(errors)) {
    return Result.succeed(metadata);
  }
  return Result.fail(`yaml: unmarshal errors:\n  ${Arr.join(errors, "\n  ")}`);
};

const fromOn = (on: YamlNode): Result.Result<ReusableMetadata, string> => {
  const call = pipe(
    pairsOf(on),
    Arr.findFirst((pair) => isCall(pair.key)),
  );
  if (on.kind === YAML_KIND.mapping && Option.isSome(call)) {
    return decodeCall(call.value.value);
  }
  if (
    (on.kind === YAML_KIND.scalar && isCall(on)) ||
    (on.kind === YAML_KIND.sequence && pipe(on.children, Arr.some(isCall)))
  ) {
    return Result.succeed(EMPTY_METADATA);
  }
  return Result.fail(
    `"workflow_call" event trigger is not found in "on:" at line:${String(on.line)}, column:${String(on.column)}`,
  );
};

export const reusableOf = readYaml((source: Source): Result.Result<ReusableMetadata, string> => {
  const on = pipe(
    Option.fromNullishOr(source.yaml),
    Option.filter((root) => root.kind === YAML_KIND.mapping),
    Option.flatMap(valueAt("on")),
  );
  if (Option.isNone(on)) {
    return Result.fail('"on:" is not found');
  }
  return fromOn(on.value);
});

import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Source, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, Result, pipe } from "effect";

import { decodeString, isPresent, readYaml, section } from "#/go-yaml/index.ts";
import type { Complain } from "#/go-yaml/index.ts";

import { decodeInputs, decodeOutputs } from "./decode-inputs.ts";
import { decodeBranding, decodeRuns } from "./decode-runs.ts";
import { EMPTY_ACTION } from "./types.ts";
import type { ActionMetadata } from "./types.ts";

/** @hime5 fu4-workflow-model.action.only-error */
const ONLY_ERROR = 1;

const metadataOf = (complain: Complain, node: YamlNode): ActionMetadata => {
  if (!isPresent(complain)(node, YAML_KIND.mapping, "actionlint.ActionMetadata")) {
    return EMPTY_ACTION;
  }
  const at = section(node);
  return {
    ...EMPTY_ACTION,
    name: at("name", decodeString(complain), ""),
    description: at("description", decodeString(complain), ""),
    inputs: at("inputs", decodeInputs(complain), {}),
    outputs: at("outputs", decodeOutputs(complain), {}),
    runs: at("runs", decodeRuns(complain), EMPTY_ACTION.runs),
    branding: at("branding", decodeBranding(complain), EMPTY_ACTION.branding),
  };
};

const failure = (errors: readonly string[]): string => {
  if (errors.length === ONLY_ERROR) {
    return Arr.join(errors, "");
  }
  return `yaml: unmarshal errors:  ${Arr.join(errors, "  ")}`;
};

export const decodeAction = readYaml((source: Source): Result.Result<ActionMetadata, string> => {
  const root = Option.fromNullishOr(source.yaml);
  if (Option.isNone(root)) {
    return Result.succeed(EMPTY_ACTION);
  }
  const errors: string[] = [];
  const metadata = metadataOf((message) => {
    errors.push(message);
  }, root.value);
  return pipe(
    Result.succeed(metadata),
    Result.filterOrFail(
      () => Arr.isReadonlyArrayEmpty(errors),
      () => failure(errors),
    ),
  );
});

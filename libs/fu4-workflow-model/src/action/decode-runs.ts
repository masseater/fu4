import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { valueAt } from "@r_masseater/fu4-rule-kit/yaml";
import { Option, Record as Rec, pipe } from "effect";

import { decodeString, isPresent } from "#/go-yaml/index.ts";
import type { Complain } from "#/go-yaml/index.ts";

import { EMPTY_RUNS } from "./types.ts";
import type { ActionRuns, Branding } from "./types.ts";

/** @hime5 fu4-workflow-model.action.any-list-type */
const ANY_LIST = "[]interface {}";

/** @hime5 fu4-workflow-model.action.any-map-type */
const ANY_MAP = "map[string]interface {}";

/** @hime5 fu4-workflow-model.action.typed-keys */
const TYPED_KEYS = {
  args: [YAML_KIND.sequence, ANY_LIST],
  env: [YAML_KIND.mapping, ANY_MAP],
} as const;

const stringAt =
  (complain: Complain, node: YamlNode) =>
  (key: string): string =>
    pipe(
      valueAt(key)(node),
      Option.map(decodeString(complain)),
      Option.getOrElse(() => ""),
    );

const stepsOf = (complain: Complain, node: YamlNode): Option.Option<number> =>
  pipe(
    valueAt("steps")(node),
    Option.filter((steps) => isPresent(complain)(steps, YAML_KIND.sequence, ANY_LIST)),
    Option.map((steps) => steps.children.length),
  );

const typedKeysAt = (
  complain: Complain,
  node: YamlNode,
): Record<keyof typeof TYPED_KEYS, boolean> =>
  pipe(
    TYPED_KEYS,
    Rec.map(([kind, target], key) =>
      Option.exists(valueAt(key)(node), (value) => isPresent(complain)(value, kind, target)),
    ),
  );

export const decodeRuns =
  (complain: Complain) =>
  (node: YamlNode): ActionRuns => {
    if (!isPresent(complain)(node, YAML_KIND.mapping, "actionlint.ActionMetadataRuns")) {
      return EMPTY_RUNS;
    }
    const text = stringAt(complain, node);
    return {
      using: text("using"),
      main: text("main"),
      pre: text("pre"),
      preIf: text("pre-if"),
      post: text("post"),
      postIf: text("post-if"),
      image: text("image"),
      preEntrypoint: text("pre-entrypoint"),
      entrypoint: text("entrypoint"),
      postEntrypoint: text("post-entrypoint"),
      steps: stepsOf(complain, node),
      ...typedKeysAt(complain, node),
    };
  };

export const decodeBranding =
  (complain: Complain) =>
  (node: YamlNode): Branding => {
    if (!isPresent(complain)(node, YAML_KIND.mapping, "actionlint.ActionMetadataBranding")) {
      return { icon: "", color: "" };
    }
    const text = stringAt(complain, node);
    return { icon: text("icon"), color: text("color") };
  };

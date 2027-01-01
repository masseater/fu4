import { YAML_STYLE } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, YamlNode } from "@r_masseater/fu4-rule-kit/engine";

/** @hime5 fu4-workflow-model.places.text */
export interface Text extends Position {
  readonly value: string;
  readonly quoted: boolean;
}

export const isQuoted = (node: YamlNode): boolean =>
  node.style === YAML_STYLE.singleQuoted || node.style === YAML_STYLE.doubleQuoted;

export const textOf = (node: YamlNode): Text => ({
  value: node.value,
  quoted: isQuoted(node),
  line: node.line,
  column: node.column,
});

import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, pipe } from "effect";

import type { Text } from "#/places/index.ts";

import { parseString } from "./scalar.ts";
import type { Sink } from "./sink.ts";

export const reportEmpty =
  (sink: Sink) =>
  (section: string, node: YamlNode): void => {
    sink.error(node, `${quote(section)} section should not be empty`);
  };

export const checkNotEmpty =
  (sink: Sink) =>
  (section: string, node: YamlNode): boolean => {
    if (Arr.isReadonlyArrayEmpty(node.children)) {
      reportEmpty(sink)(section, node);
      return false;
    }
    return true;
  };

/** @hime5 fu4-workflow-model.decoding.sequence-input */
export interface SequenceInput {
  readonly section: string;
  readonly node: YamlNode;
  readonly allowEmpty: boolean;
}

export const checkSequence =
  (sink: Sink) =>
  (input: SequenceInput): boolean => {
    const { node, section } = input;
    if (node.kind !== YAML_KIND.sequence) {
      sink.error(
        node,
        `${quote(section)} section must be sequence node but got ${node.kind} node with ${quote(node.tag)} tag`,
      );
      return false;
    }
    return input.allowEmpty || checkNotEmpty(sink)(section, node);
  };

export const parseStringSequence =
  (sink: Sink) =>
  (input: SequenceInput): readonly Text[] => {
    if (!checkSequence(sink)(input)) {
      return [];
    }
    return pipe(input.node.children, Arr.map(parseString(sink)));
  };

export const parseStringOrSequence =
  (sink: Sink) =>
  (input: SequenceInput): readonly Text[] => {
    const { node } = input;
    if (node.kind !== YAML_KIND.scalar) {
      return parseStringSequence(sink)(input);
    }
    if (input.allowEmpty && node.tag === "!!null") {
      return [];
    }
    return [parseString(sink)(node)];
  };

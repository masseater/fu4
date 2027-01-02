import { Array as Arr, Option, pipe } from "effect";

import { YAML_KIND } from "#/engine/index.ts";
import type { Position, YamlNode } from "#/engine/index.ts";

/** @hime5 fu4-rule-kit.yaml.entry-width */
const ENTRY_WIDTH = 2;

/** @hime5 fu4-rule-kit.yaml.key-offset */
const KEY = 0;

/** @hime5 fu4-rule-kit.yaml.value-offset */
const VALUE_OFFSET = 1;

/** @hime5 fu4-rule-kit.yaml.yaml-entry */
export interface YamlEntry {
  readonly key: YamlNode;
  readonly value: YamlNode;
}

export const isNull = (node: YamlNode): boolean =>
  node.kind === YAML_KIND.scalar && node.tag === "!!null";

export const pairsOf = (node: YamlNode): readonly YamlEntry[] => {
  if (node.kind !== YAML_KIND.mapping) {
    return [];
  }
  return pipe(
    Arr.chunksOf(node.children, ENTRY_WIDTH),
    Arr.flatMap((chunk) =>
      pipe(
        Option.all([Arr.get(chunk, KEY), Arr.get(chunk, VALUE_OFFSET)]),
        Option.map(([key, value]): YamlEntry => ({ key, value })),
        Option.toArray,
      ),
    ),
  );
};

export const keysOf = (node: YamlNode): readonly string[] =>
  pipe(
    pairsOf(node),
    Arr.map((pair) => pair.key.value),
  );

export const valueAt =
  (key: string) =>
  (node: YamlNode): Option.Option<YamlNode> =>
    pipe(
      pairsOf(node),
      Arr.findFirst((pair) => pair.key.value === key),
      Option.map((pair) => pair.value),
    );

export const describePosition = (position: Position): string =>
  `line:${String(position.line)},col:${String(position.column)}`;

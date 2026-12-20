import type { Position, Source, YamlNode } from "@r_masseater/fu4";
import { YAML_KIND, YAML_STYLE } from "@r_masseater/fu4";
import { Array as Arr, Option, Result, pipe } from "effect";

/** @hime5 fu4-rules.yaml-node.entry-width */
const PAIR = 2;

/** @hime5 fu4-rules.yaml-node.key-offset */
const KEY = 0;

/** @hime5 fu4-rules.yaml-node.value-offset */
const VALUE = 1;

/** @hime5 fu4-rules.yaml-node.pair */
export interface Pair {
  readonly key: YamlNode;
  readonly value: YamlNode;
}

/** @hime5 fu4-rules.yaml-node.text */
export interface Text extends Position {
  readonly value: string;
  readonly quoted: boolean;
}

export const isQuoted = (node: YamlNode): boolean =>
  node.style === YAML_STYLE.singleQuoted || node.style === YAML_STYLE.doubleQuoted;

export const isNull = (node: YamlNode): boolean =>
  node.kind === YAML_KIND.scalar && node.tag === "!!null";

export const pairsOf = (node: YamlNode): readonly Pair[] => {
  if (node.kind !== YAML_KIND.mapping) {
    return [];
  }
  return pipe(
    Arr.chunksOf(node.children, PAIR),
    Arr.flatMap((chunk) =>
      pipe(
        Option.all([Arr.get(chunk, KEY), Arr.get(chunk, VALUE)]),
        Option.map(([key, value]): Pair => ({ key, value })),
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

export const textOf = (node: YamlNode): Text => ({
  value: node.value,
  quoted: isQuoted(node),
  line: node.line,
  column: node.column,
});

export const describePosition = (position: Position): string =>
  `line:${String(position.line)},col:${String(position.column)}`;

export const readYaml =
  <Value>(read: (source: Source) => Result.Result<Value, string>) =>
  (source: Source): Result.Result<Value, string> =>
    pipe(
      Arr.head(source.errors),
      Option.match({
        onNone: () => read(source),
        onSome: (error) => Result.fail(`yaml: line ${String(error.line)}: ${error.message}`),
      }),
    );

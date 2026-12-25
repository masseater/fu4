import { Array as Arr, Option, Record as Rec, Result, String as Str, pipe } from "effect";

import type { Position, YamlNode } from "#/fu4.ts";
import { YAML_KIND } from "#/fu4.ts";
import { quote, quotes } from "#/text/index.ts";
import { describePosition, isNull, pairsOf } from "#/yaml/index.ts";
import type { Fault } from "#/yamlpath/index.ts";

/** @hime5 fu4-rules.decode.mistake */
export interface Mistake extends Fault {
  readonly wanted: readonly string[];
}

export type Decoder<Value> = (node: YamlNode) => Result.Result<Value, Mistake>;

/** @hime5 fu4-rules.decode.fields */
export interface Fields {
  readonly node: YamlNode;
  readonly entries: ReadonlyMap<string, YamlNode>;
}

/** @hime5 fu4-rules.decode.numeric-tags */
const NUMERIC = new Set(["!!int", "!!float"]);

/** @hime5 fu4-rules.decode.unsigned-minimum */
const MINIMUM = 0;

/** @hime5 fu4-rules.decode.collection-names */
const COLLECTIONS: Readonly<Record<string, string>> = {
  [YAML_KIND.mapping]: "a mapping",
  [YAML_KIND.sequence]: "a sequence",
  [YAML_KIND.alias]: "an alias",
};

/** @hime5 fu4-rules.decode.scalar-names */
const SCALARS: Readonly<Record<string, string>> = {
  "!!null": "null",
  "!!bool": "a boolean",
  "!!int": "a number",
  "!!float": "a number",
  "!!str": "a string",
};

export const isString = (node: YamlNode): boolean =>
  node.kind === YAML_KIND.scalar && node.tag === "!!str";

const nameOf = ({ kind, tag }: YamlNode): string =>
  pipe(
    Rec.get(COLLECTIONS, kind),
    Option.orElse(() => Rec.get(SCALARS, tag)),
    Option.getOrElse(() => `a value tagged ${tag}`),
  );

const either = (words: readonly string[]): string => {
  const [last, ...before] = Arr.reverse(words);
  return pipe(
    [Arr.join(Arr.reverse(before), ", "), last ?? ""],
    Arr.filter(Str.isNonEmpty),
    Arr.join(" or "),
  );
};

export const mistake =
  (at: Position) =>
  (message: string): Mistake => ({ at, message, wanted: [] });

export const mismatch = (node: YamlNode, ...wanted: readonly string[]): Mistake => ({
  at: node,
  message: `expected ${either(wanted)}, but found ${nameOf(node)}`,
  wanted,
});

export const missing = (at: Position, ...names: readonly string[]): Mistake =>
  mistake(at)(`${pipe(names, Arr.map(quote), either)} is missing`);

export const string: Decoder<string> = (node) =>
  Result.liftPredicate(
    node.value,
    () => isString(node),
    () => mismatch(node, "a string"),
  );

export const anyScalar: Decoder<string> = (node) =>
  Result.liftPredicate(
    node.value,
    () => node.kind === YAML_KIND.scalar && !isNull(node),
    () => mismatch(node, "a string"),
  );

export const boolean: Decoder<boolean> = (node) =>
  Result.liftPredicate(
    Str.toLowerCase(node.value) === "true",
    () => node.kind === YAML_KIND.scalar && node.tag === "!!bool",
    () => mismatch(node, "a boolean"),
  );

export const number: Decoder<number> = (node) =>
  Result.liftPredicate(
    Number(node.value),
    () => node.kind === YAML_KIND.scalar && NUMERIC.has(node.tag),
    () => mismatch(node, "a number"),
  );

export const notUnsigned = (node: YamlNode): Mistake =>
  mistake(node)(`${quote(node.value)} is not a whole number of 0 or more`);

export const unsigned: Decoder<number> = (node) =>
  Result.flatMap(number(node), (value) =>
    Result.liftPredicate(
      value,
      (each) => node.tag === "!!int" && each >= MINIMUM,
      () => notUnsigned(node),
    ),
  );

export const unit: Decoder<true> = (node) =>
  Result.liftPredicate(
    true as const,
    () => isNull(node),
    () => mismatch(node, "null"),
  );

export const literal =
  <const Value extends string>(values: readonly Value[]): Decoder<Value> =>
  (node) =>
    Result.flatMap(string(node), (value) =>
      Result.fromOption(
        Arr.findFirst(values, (each) => each === value),
        () => mistake(node)(`${quote(value)} is not one of ${quotes(values)}`),
      ),
    );

export const sequence =
  <Value>(item: Decoder<Value>): Decoder<readonly Value[]> =>
  (node) => {
    if (node.kind !== YAML_KIND.sequence) {
      return Result.fail(mismatch(node, "a sequence"));
    }
    return Result.all(pipe(node.children, Arr.map(item)));
  };

export const entriesOf = (
  node: YamlNode,
): Result.Result<readonly (readonly [string, YamlNode])[], Mistake> => {
  if (node.kind !== YAML_KIND.mapping) {
    return Result.fail(mismatch(node, "a mapping"));
  }
  return Result.all(
    Arr.map(pairsOf(node), (pair) =>
      Result.map(string(pair.key), (key) => [key, pair.value] as const),
    ),
  );
};

const entryOf =
  <Value>(value: Decoder<Value>) =>
  ([key, each]: readonly [string, YamlNode]): Result.Result<readonly [string, Value], Mistake> =>
    pipe(
      value(each),
      Result.map((decoded) => [key, decoded] as const),
    );

export const record =
  <Value>(value: Decoder<Value>): Decoder<ReadonlyMap<string, Value>> =>
  (node) => {
    const entry = entryOf(value);
    return pipe(
      entriesOf(node),
      Result.flatMap((entries) => Result.all(pipe(entries, Arr.map(entry)))),
      Result.map((decoded) => new Map(decoded)),
    );
  };

const duplicateIn = (node: YamlNode): Option.Option<Mistake> => {
  const keys = Arr.map(pairsOf(node), (pair) => pair.key);
  return Arr.findFirst(keys, (key, index) =>
    pipe(
      Arr.take(keys, index),
      Arr.findFirst((previous) => previous.value === key.value),
      Option.map((previous) =>
        mistake(key)(
          `key ${quote(key.value)} is duplicated. previously defined at ${describePosition(previous)}`,
        ),
      ),
    ),
  );
};

export const fieldsOf = (node: YamlNode): Result.Result<Fields, Mistake> =>
  Result.flatMap(entriesOf(node), (entries) =>
    Option.match(duplicateIn(node), {
      onNone: () => Result.succeed({ node, entries: new Map(entries) }),
      onSome: Result.fail,
    }),
  );

export const nodeAt =
  (fields: Fields) =>
  (name: string): Option.Option<YamlNode> =>
    Option.fromNullishOr(fields.entries.get(name));

export const required =
  (name: string) =>
  <Value>(decoder: Decoder<Value>) =>
  (fields: Fields): Result.Result<Value, Mistake> =>
    Option.match(nodeAt(fields)(name), {
      onNone: () => Result.fail(missing(fields.node, name)),
      onSome: decoder,
    });

export const optional =
  (name: string) =>
  <Value>(decoder: Decoder<Value>) =>
  (fields: Fields): Result.Result<Option.Option<Value>, Mistake> =>
    Option.match(
      pipe(
        nodeAt(fields)(name),
        Option.filter((node) => !isNull(node)),
      ),
      {
        onNone: () => Result.succeed(Option.none()),
        onSome: (node) => Result.map(decoder(node), Option.some),
      },
    );

export const defaulted =
  (name: string) =>
  <Value>(decoder: Decoder<Value>) =>
  (fallback: () => NoInfer<Value>) =>
  (fields: Fields): Result.Result<Value, Mistake> =>
    Option.match(nodeAt(fields)(name), {
      onNone: () => Result.succeed(fallback()),
      onSome: decoder,
    });

export const nullDefaulted =
  (name: string) =>
  <Value>(decoder: Decoder<Value>) =>
  (fallback: () => NoInfer<Value>) =>
  (fields: Fields): Result.Result<Value, Mistake> =>
    Option.match(
      pipe(
        nodeAt(fields)(name),
        Option.filter((node) => !isNull(node)),
      ),
      {
        onNone: () => Result.succeed(fallback()),
        onSome: decoder,
      },
    );

const reasonAt =
  (node: YamlNode) =>
  (mistakes: readonly Mistake[]): Mistake =>
    pipe(
      mistakes,
      Arr.findFirst(({ at, wanted }) => at !== node || Arr.isReadonlyArrayEmpty(wanted)),
      Option.getOrElse(() =>
        mismatch(
          node,
          ...pipe(
            mistakes,
            Arr.flatMap(({ wanted }) => wanted),
            Arr.dedupe,
          ),
        ),
      ),
    );

export const untagged =
  <Value>(...decoders: readonly Decoder<Value>[]): Decoder<Value> =>
  (node) => {
    const mistakes: Mistake[] = [];
    for (const decoder of decoders) {
      const decoded = decoder(node);
      if (Result.isSuccess(decoded)) {
        return decoded;
      }
      mistakes.push(decoded.failure);
    }
    return Result.fail(reasonAt(node)(mistakes));
  };

export const scalarOrVector = <Value>(item: Decoder<Value>): Decoder<readonly Value[]> =>
  untagged<readonly Value[]>((node) => Result.map(item(node), Arr.of), sequence(item));

export const map =
  <Value>(decoder: Decoder<Value>) =>
  <Output>(transform: (value: Value) => Output): Decoder<Output> =>
  (node) =>
    Result.map(decoder(node), transform);

export const struct =
  <Value>(build: (fields: Fields) => Result.Result<Value, Mistake>): Decoder<Value> =>
  (node) =>
    Result.flatMap(fieldsOf(node), build);

export const keyed = <Value>(byKey: Readonly<Record<string, Decoder<Value>>>): Decoder<Value> =>
  struct(({ node, entries }) => {
    const decoders = pipe(
      Rec.toEntries(byKey),
      Arr.filter(([key]) => entries.has(key)),
      Arr.map(([, decoder]) => decoder),
    );
    if (Arr.isReadonlyArrayEmpty(decoders)) {
      return Result.fail(missing(node, ...Rec.keys(byKey)));
    }
    return untagged(...decoders)(node);
  });

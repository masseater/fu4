import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { isNull } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import {
  boolean,
  defaulted,
  entriesOf,
  map,
  numberOf,
  optional,
  record,
  required,
  sequence,
  string,
  struct,
  unsigned,
  untagged,
} from "#/decoding/index.ts";
import type { Decoder, Mistake } from "#/decoding/index.ts";
import { emptyEnv, env, loe } from "#/field-decoding/index.ts";
import type { LoE } from "#/literal-or-expression/index.ts";
import { parseDocker } from "#/uses/index.ts";

import type {
  Container,
  Matrix,
  MatrixRow,
  MatrixValue,
  NormalJobModel,
  Strategy,
} from "./model.ts";
import { noStrings } from "./strings.ts";

const floatText = (value: number): string => {
  if (Number.isInteger(value)) {
    return `${String(value)}.0`;
  }
  return String(value);
};

const numberText = ({ tag }: YamlNode, value: number): string => {
  if (tag === "!!float") {
    return floatText(value);
  }
  return String(value);
};

const scalarText = (node: YamlNode): MatrixValue => {
  if (isNull(node)) {
    return { kind: "null" };
  }
  if (node.tag === "!!bool") {
    return { kind: "scalar", text: Str.toLowerCase(node.value) };
  }
  const text = Option.match(numberOf(node), {
    onNone: () => node.value,
    onSome: (value) => numberText(node, value),
  });
  return { kind: "scalar", text };
};

export const matrixValue = (node: YamlNode): MatrixValue => {
  if (node.kind === YAML_KIND.sequence) {
    return { kind: "array", items: pipe(node.children, Arr.map(matrixValue)) };
  }
  if (node.kind === YAML_KIND.mapping) {
    return {
      kind: "object",
      entries: pipe(
        Result.getOrElse(entriesOf(node), () => []),
        Arr.map(([key, value]) => [key, matrixValue(value)] as const),
      ),
    };
  }
  return scalarText(node);
};

const anyValue: Decoder<MatrixValue> = (node) => Result.succeed(matrixValue(node));

const matrixRow: Decoder<MatrixRow> = (node) =>
  Result.map(entriesOf(node), (entries) =>
    pipe(
      entries,
      Arr.map(([key, value]) => [key, matrixValue(value)] as const),
    ),
  );

/** @hime5 fu4-zizmor-documents.workflow.reserved-matrix-keys */
const RESERVED = new Set(["include", "exclude"]);

const dimensionValues = loe(sequence(anyValue));

const dimension = ([key, value]: readonly [string, YamlNode]): Result.Result<
  readonly [string, LoE<readonly MatrixValue[]>],
  Mistake
> =>
  pipe(
    dimensionValues(value),
    Result.map((decoded) => [key, decoded] as const),
  );

const dimensions: Decoder<Matrix["dimensions"]> = (node) =>
  pipe(
    entriesOf(node),
    Result.flatMap((entries) =>
      pipe(
        entries,
        Arr.filter(([key]) => !RESERVED.has(key)),
        Arr.map(dimension),
        Result.all,
      ),
    ),
    Result.map((value) => ({ type: "literal", value }) as const),
  );

const matrixRows = loe(sequence(matrixRow));

const noRows = (): { readonly type: "literal"; readonly value: readonly never[] } => ({
  type: "literal",
  value: [],
});

const matrix: Decoder<Matrix> = struct((fields) =>
  Result.gen(function* decode() {
    const include = yield* defaulted("include")(matrixRows)(noRows)(fields);
    const exclude = yield* defaulted("exclude")(matrixRows)(noRows)(fields);
    const dims = yield* dimensions(fields.node);
    return { include, exclude, dimensions: dims };
  }),
);

export const strategy: Decoder<Strategy> = struct((fields) =>
  Result.gen(function* decode() {
    const each = yield* optional("matrix")(loe(matrix))(fields);
    yield* optional("fail-fast")(loe(boolean))(fields);
    yield* optional("max-parallel")(loe(unsigned))(fields);
    return { matrix: each };
  }),
);

const dockerImage = loe(map(string)((raw) => parseDocker(raw)));

const credentials = struct((fields) =>
  Result.gen(function* decode() {
    const username = yield* optional("username")(string)(fields);
    const password = yield* optional("password")(string)(fields);
    return { username, password };
  }),
);

export const container: Decoder<Container> = untagged<Container>(
  map(dockerImage)((image): Container => ({ type: "name", image })),
  struct((fields) =>
    Result.gen(function* decode() {
      const image = yield* required("image")(dockerImage)(fields);
      const creds = yield* optional("credentials")(credentials)(fields);
      const containerEnv = yield* defaulted("env")(loe(env))(emptyEnv)(fields);
      yield* defaulted("volumes")(sequence(string))(noStrings)(fields);
      yield* optional("options")(string)(fields);
      return {
        type: "container",
        image,
        credentials: creds,
        env: containerEnv,
      };
    }),
  ),
);

export const services: Decoder<NormalJobModel["services"]> = loe((node) =>
  Result.map(record(container)(node), (each) => [...each.entries()]),
);

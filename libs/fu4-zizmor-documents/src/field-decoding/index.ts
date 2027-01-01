import { Result, String as Str } from "effect";
import type { Option } from "effect";

import {
  boolean,
  isString,
  map,
  mistake,
  number,
  optional,
  record,
  string,
  unit,
  untagged,
} from "#/decoding/index.ts";
import type { Decoder, Fields, Mistake } from "#/decoding/index.ts";
import type { EnvValue } from "#/env/index.ts";
import type { If, LoE } from "#/literal-or-expression/index.ts";
import { parseUses } from "#/uses/index.ts";
import type { Uses } from "#/uses/index.ts";

/** @hime5 fu4-zizmor-documents.field-decoding.open */
const OPEN = "${{";

/** @hime5 fu4-zizmor-documents.field-decoding.close */
const CLOSE = "}}";

/** @hime5 fu4-zizmor-documents.field-decoding.falsy */
const FALSY = 0;

const isFenced = (raw: string): boolean => Str.startsWith(OPEN)(raw) && Str.endsWith(CLOSE)(raw);

export const loe =
  <Value>(inner: Decoder<Value>): Decoder<LoE<Value>> =>
  (node) => {
    if (isString(node) && isFenced(node.value)) {
      return Result.succeed({ type: "expr", raw: node.value });
    }
    return Result.map(inner(node), (value) => ({ type: "literal", value }));
  };

export const envValue: Decoder<EnvValue> = untagged<EnvValue>(
  map(unit)(() => ({ type: "string", value: "" })),
  map(string)((value) => ({ type: "string", value })),
  map(number)((value) => ({ type: "number", value })),
  map(boolean)((value) => ({ type: "boolean", value })),
);

export const env: Decoder<ReadonlyMap<string, EnvValue>> = record(envValue);

export const emptyEnv = (): LoE<ReadonlyMap<string, EnvValue>> => ({
  type: "literal",
  value: new Map(),
});

export const ifCondition: Decoder<If> = untagged<If>(
  map(boolean)((value) => ({ type: "bool", value })),
  map(number)((value) => ({ type: "bool", value: value !== FALSY && !Number.isNaN(value) })),
  map(string)((raw) => ({ type: "expr", raw })),
);

export const stepUses: Decoder<Uses> = (node) =>
  Result.flatMap(string(node), (raw) => Result.mapError(parseUses(raw), mistake(node)));

export const reusableUses: Decoder<Uses> = (node) =>
  Result.flatMap(stepUses(node), (uses) => {
    if (uses.type === "docker") {
      return Result.fail(mistake(node)("docker action invalid in reusable workflow `uses`"));
    }
    if (uses.type === "local" && Str.includes("@")(uses.raw)) {
      return Result.fail(mistake(node)("local reusable workflow reference can't specify `@<ref>`"));
    }
    return Result.succeed(uses);
  });

/** @hime5 fu4-zizmor-documents.field-decoding.step-head */
export interface StepHead {
  readonly id: Option.Option<string>;
  readonly if: Option.Option<If>;
  readonly name: Option.Option<string>;
}

export const stepHead = (fields: Fields): Result.Result<StepHead, Mistake> =>
  Result.gen(function* decode() {
    const id = yield* optional("id")(string)(fields);
    const condition = yield* optional("if")(ifCondition)(fields);
    const name = yield* optional("name")(string)(fields);
    return { id, if: condition, name };
  });

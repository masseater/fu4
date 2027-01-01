import type { Position, Source } from "@r_masseater/fu4-rule-kit/engine";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import { lengthAt } from "@r_masseater/fu4-rule-kit/yamlpath";
import type { Option } from "effect";

import type { Sink } from "#/decoding/index.ts";
import type { Workflow } from "#/model/index.ts";

import { parseComposite } from "./composite.ts";
import type { Composite } from "./composite.ts";
import { parseWorkflow } from "./parse.ts";

/** @hime5 fu4-workflow-model.documents.problem */
export interface Problem extends Position {
  readonly message: string;
  readonly length?: number;
}

export interface Parsed<Value> {
  readonly value?: Value;
  readonly errors: readonly Problem[];
}

type Parse<Value> = (sink: Sink) => (source: Source) => Option.Option<Value>;

const parsedWith = <Value>(parse: Parse<Value>): ((source: Source) => Parsed<Value>) => {
  const seen = new WeakMap<Source, Parsed<Value>>();
  const read = (source: Source): Parsed<Value> => {
    const errors: Problem[] = [];
    const value = parse({
      error: (at, message) => {
        errors.push({
          line: at.line,
          column: at.column,
          message,
          ...optional("length")(lengthAt(source)(at)),
        });
      },
    })(source);
    return { errors, ...optional("value")(value) };
  };
  return (source) => seen.getOrInsertComputed(source, () => read(source));
};

export const workflowOf: (source: Source) => Parsed<Workflow> = parsedWith(parseWorkflow);

export const compositeOf: (source: Source) => Parsed<Composite> = parsedWith(parseComposite);

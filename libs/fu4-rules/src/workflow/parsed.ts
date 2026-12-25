import type { Option } from "effect";

import type { Position, Source } from "#/fu4.ts";
import { optional } from "#/record/index.ts";
import { parseWorkflow } from "#/workflow/parse.ts";
import { lengthAt } from "#/yamlpath/index.ts";

import { parseComposite } from "./composite.ts";
import type { Composite } from "./composite.ts";
import type { Workflow } from "./job-types.ts";
import type { Sink } from "./sink.ts";

/** @hime5 fu4-rules.parsed.problem */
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

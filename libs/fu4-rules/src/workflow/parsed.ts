import type { Position, Source } from "#/fu4.ts";
import { optional } from "#/record/index.ts";
import { parseWorkflow } from "#/workflow/parse.ts";
import { lengthAt } from "#/yamlpath/index.ts";

import type { Workflow } from "./job-types.ts";

/** @hime5 fu4-rules.parsed.problem */
export interface Problem extends Position {
  readonly message: string;
  readonly length?: number;
}

/** @hime5 fu4-rules.parsed.parsed-workflow */
export interface ParsedWorkflow {
  readonly workflow?: Workflow;
  readonly errors: readonly Problem[];
}

/** @hime5 fu4-rules.parsed.parse-cache */
const parsed = new WeakMap<Source, ParsedWorkflow>();

const parse = (source: Source): ParsedWorkflow => {
  const errors: Problem[] = [];
  const workflow = parseWorkflow({
    error: (at, message) => {
      errors.push({
        line: at.line,
        column: at.column,
        message,
        ...optional("length")(lengthAt(source)(at)),
      });
    },
  })(source);
  return { errors, ...optional("workflow")(workflow) };
};

export const workflowOf = (source: Source): ParsedWorkflow =>
  parsed.getOrInsertComputed(source, () => parse(source));

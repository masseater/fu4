import codeqlSinks from "@r_masseater/fu4-github-data/zizmor/codeql-injection-sinks.json" with { type: "json" };
import type { EnvValue } from "@r_masseater/fu4-zizmor-documents/env";
import type { RepositoryUses } from "@r_masseater/fu4-zizmor-documents/uses";
import { Array as Arr, Option, Result, Schema, pipe } from "effect";

import { annotated, keyOnly, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import { parsePattern, patternMatches, usesRef } from "#/uses/index.ts";
import type { UsesPattern } from "#/uses/index.ts";
import { isRepositoryBody } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.template-injection.extra-sinks */
const EXTRA_SINKS: readonly (readonly [string, readonly string[]])[] = [
  ["amadevus/pwsh-script", ["script"]],
  ["jannekem/run-python-script-action", ["script"]],
  ["cardinalby/js-eval-action", ["expression"]],
  ["addnab/docker-run-action", ["options", "run"]],
];

/** @hime5 fu4-zizmor-audits.template-injection.sink-table */
const SinkTable = Schema.Array(Schema.Tuple([Schema.String, Schema.Array(Schema.String)]));

/** @hime5 fu4-zizmor-audits.template-injection.codeql-sinks */
const CODEQL_SINKS = Result.getOrThrow(Schema.decodeUnknownResult(SinkTable)(codeqlSinks));

const sinkOf = ([pattern, inputs]: readonly [string, readonly string[]]): readonly [
  UsesPattern,
  readonly string[],
] => [Result.getOrThrow(parsePattern(pattern)), inputs];

/** @hime5 fu4-zizmor-audits.template-injection.sinks */
const SINKS: readonly (readonly [UsesPattern, readonly string[]])[] = pipe(
  [...CODEQL_SINKS, ...EXTRA_SINKS],
  Arr.map(sinkOf),
);

/** @hime5 fu4-zizmor-audits.template-injection.script */
export interface Script {
  readonly text: string;
  readonly location: SymbolicLocation;
  readonly related: readonly SymbolicLocation[];
}

const sinksOf = (uses: RepositoryUses): readonly string[] =>
  pipe(
    Arr.findFirst(SINKS, ([pattern]) => patternMatches(pattern)(usesRef(uses))),
    Option.match({ onNone: () => [], onSome: ([, inputs]) => inputs }),
  );

const stringInput =
  (inputs: ReadonlyMap<string, EnvValue>) =>
  (input: string): Option.Option<string> =>
    pipe(
      Option.fromNullishOr(inputs.get(input)),
      Option.flatMap((value) => {
        if (value.type === "string") {
          return Option.some(value.value);
        }
        return Option.none();
      }),
    );

export const scriptsOf = (view: StepView): readonly Script[] => {
  const { body, location } = view;
  if (body.type === "run") {
    return [
      {
        text: body.run,
        location: withKeys("run")(location),
        related: [keyOnly(annotated("this run block")(withKeys("run")(location)))],
      },
    ];
  }
  if (!isRepositoryBody(body) || body.with.type !== "literal") {
    return [];
  }
  const inputs = body.with.value;
  return pipe(
    sinksOf(body.uses),
    Arr.flatMap((input) =>
      pipe(
        stringInput(inputs)(input),
        Option.map((text) => ({
          text,
          location: withKeys("with", input)(location),
          related: [
            annotated("action accepts arbitrary code")(withKeys("uses")(location)),
            keyOnly(annotated("via this input")(withKeys("with", input)(location))),
          ],
        })),
        Option.toArray,
      ),
    ),
  );
};

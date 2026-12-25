import { Array as Arr, Option, Predicate, String as Str, pipe } from "effect";

import type { Source, YamlNode } from "#/fu4.ts";
import type { Step } from "#/workflow/job-types.ts";
import { keysOf, pairsOf, textOf, valueAt } from "#/yaml/index.ts";
import type { Text } from "#/yaml/index.ts";

import { COMPOSITE_STEP_KEYS } from "./exec.ts";
import { reportMissing } from "./sink.ts";
import type { Sink } from "./sink.ts";
import { parseSteps } from "./steps.ts";

/** @hime5 fu4-rules.composite.composite */
export interface Composite {
  readonly inputs: readonly string[];
  readonly outputs: readonly Text[];
  readonly steps: readonly Step[];
}

/** @hime5 fu4-rules.composite.using */
const COMPOSITE = "composite";

const inputsOf = (root: YamlNode): readonly string[] =>
  pipe(
    Option.toArray(valueAt("inputs")(root)),
    Arr.flatMap(keysOf),
    Arr.map((name) => Str.toLowerCase(name)),
  );

const outputsOf = (root: YamlNode): readonly Text[] =>
  pipe(
    Option.toArray(valueAt("outputs")(root)),
    Arr.flatMap(pairsOf),
    Arr.flatMap(({ value }) => Option.toArray(valueAt("value")(value))),
    Arr.map(textOf),
  );

const checkShells =
  (sink: Sink) =>
  (steps: readonly Step[]): void => {
    for (const { exec } of steps) {
      if (Predicate.isNotNullish(exec) && exec.type === "run") {
        for (const run of Option.toArray(Option.fromNullishOr(exec.runPosition))) {
          reportMissing(sink)(
            exec.shell,
            run,
            '"shell" section is missing in step to run shell command. composite actions have no default shell',
          );
        }
      }
    }
  };

const stepsOf =
  (sink: Sink) =>
  (runs: YamlNode): readonly Step[] => {
    const steps = pipe(
      valueAt("steps")(runs),
      Option.flatMap(parseSteps({ sink, common: COMPOSITE_STEP_KEYS, allowEmpty: true })),
      Option.getOrElse((): readonly Step[] => []),
    );
    checkShells(sink)(steps);
    return steps;
  };

const isComposite = (runs: YamlNode): boolean =>
  Option.exists(valueAt("using")(runs), ({ value }) => Str.toLowerCase(value) === COMPOSITE);

export const parseComposite =
  (sink: Sink) =>
  (source: Source): Option.Option<Composite> =>
    pipe(
      Option.fromNullishOr(source.yaml),
      Option.flatMap((root) =>
        pipe(
          valueAt("runs")(root),
          Option.filter(isComposite),
          Option.map((runs) => ({
            inputs: inputsOf(root),
            outputs: outputsOf(root),
            steps: stepsOf(sink)(runs),
          })),
        ),
      ),
    );

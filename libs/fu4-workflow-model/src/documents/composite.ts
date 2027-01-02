import type { Source, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { keysOf, pairsOf, valueAt } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Option, Predicate, String as Str, pipe } from "effect";

import { RUNS_KIND } from "#/action/index.ts";
import { textOf } from "#/places/index.ts";
import type { Text } from "#/places/index.ts";
import type { Step } from "#/workflow-tree/index.ts";

import { reportMissing } from "./decoding/index.ts";
import type { Sink } from "./decoding/index.ts";
import { COMPOSITE_STEP_KEYS, parseSteps } from "./steps/index.ts";

/** @hime5 fu4-workflow-model.documents.composite */
export interface Composite {
  readonly inputs: readonly string[];
  readonly outputs: readonly Text[];
  readonly steps: readonly Step[];
}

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
      Option.flatMap(parseSteps({ sink, keys: COMPOSITE_STEP_KEYS, allowEmpty: true })),
      Option.getOrElse((): readonly Step[] => []),
    );
    checkShells(sink)(steps);
    return steps;
  };

const isComposite = (runs: YamlNode): boolean =>
  Option.exists(
    valueAt("using")(runs),
    ({ value }) => Str.toLowerCase(value) === RUNS_KIND.composite,
  );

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

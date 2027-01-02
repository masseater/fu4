import type { Source } from "@r_masseater/fu4-rule-kit/engine";
import type { pairsOf } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Option, Result, pipe } from "effect";

export type YamlEntry = ReturnType<typeof pairsOf>[number];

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

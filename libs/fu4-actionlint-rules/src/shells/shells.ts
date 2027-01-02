import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Defaults } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Option, String as Str, pipe } from "effect";

export const defaultShell = (defaults: Defaults | undefined): Option.Option<Text> =>
  pipe(
    Option.fromNullishOr(defaults),
    Option.flatMap((found) => Option.fromNullishOr(found.run)),
    Option.flatMap((run) => Option.fromNullishOr(run.shell)),
  );

export const isWindows = (label: string): boolean => {
  const lower = Str.toLowerCase(label);
  return lower === "windows" || Str.startsWith("windows-")(lower);
};

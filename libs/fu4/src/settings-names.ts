import { checksFailed } from "@r_masseater/vpa";
import type { installAll } from "@r_masseater/vpa";
import { Array as Arr, Effect, Record as Rec, pipe } from "effect";

import type { Fu4Config } from "#/config/index.ts";

type ToolError = Effect.Error<typeof installAll>;

/** @hime5 fu4.settings-names.indent */
const INDENT = "  ";

const namesIn =
  (field: "plugins" | "settings") =>
  (config: Fu4Config): readonly string[] => [
    ...pipe(config.extends ?? [], Arr.flatMap(namesIn(field))),
    ...Rec.keys(config[field] ?? {}),
  ];

const refusal = (key: string, unknown: readonly string[]): ToolError =>
  pipe(
    unknown,
    Arr.map((name) => `${INDENT}${name}`),
    Arr.prepend(`${key}: settings の名前が plugins に無い`),
    Arr.join("\n"),
    checksFailed,
  );

/** @stability experimental */
export const refuseUnknownSettings = (
  key: string,
  config: Fu4Config,
): Effect.Effect<void, ToolError> =>
  pipe(
    namesIn("settings")(config),
    Arr.difference(namesIn("plugins")(config)),
    Arr.dedupe,
    Arr.match({
      onEmpty: () => Effect.void,
      onNonEmpty: (unknown) => Effect.fail(refusal(key, unknown)),
    }),
  );

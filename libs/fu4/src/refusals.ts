import { checksFailed } from "@r_masseater/vpa";
import type { installAll } from "@r_masseater/vpa";
import { Array as Arr, Effect, Option, Record as Rec, Schema, pipe } from "effect";

import { INPUT_KINDS } from "#/config/index.ts";
import type { Fu4Config, Rule } from "#/config/index.ts";

type ToolError = Effect.Error<typeof installAll>;

/**
 * @hime5 fu4.refusals.needing-rule
 * @stability experimental
 */
export interface NeedingRule {
  readonly id: string;
  readonly needs: NonNullable<Rule["needs"]>;
}

/** @hime5 fu4.refusals.indent */
const INDENT = "  ";

const layersOf = (config: Fu4Config): readonly Fu4Config[] => [
  ...pipe(config.extends ?? [], Arr.flatMap(layersOf)),
  config,
];

const namesIn =
  (field: "plugins" | "settings") =>
  (config: Fu4Config): readonly string[] =>
    pipe(
      layersOf(config),
      Arr.flatMap((layer) => Rec.keys(layer[field] ?? {})),
    );

const rulesIn = (config: Fu4Config): readonly (readonly [string, Rule])[] =>
  pipe(
    layersOf(config),
    Arr.flatMap(({ plugins = {} }) => Rec.toEntries(plugins)),
    Rec.fromEntries,
    Rec.toEntries,
    Arr.flatMap(([name, plugin]) => {
      if ("native" in plugin) {
        return [];
      }
      return pipe(
        Rec.toEntries(plugin.rules),
        Arr.map(([rule, given]) => [`${name}/${rule}`, given] as const),
      );
    }),
  );

const enabledIn = (config: Fu4Config): ReadonlySet<string> => {
  const layers = layersOf(config);
  const everywhere = pipe(
    layers,
    Arr.flatMap(({ rules = {} }) => Rec.toEntries(rules)),
    Rec.fromEntries,
  );
  const somewhere = pipe(
    layers,
    Arr.flatMap(({ overrides = [] }) => overrides),
    Arr.flatMap(({ rules }) => Rec.toEntries(rules)),
  );
  return new Set(
    pipe(
      [...Rec.toEntries(everywhere), ...somewhere],
      Arr.filter(([, entry]) => entry !== "off"),
      Arr.map(([id]) => id),
    ),
  );
};

const refusedFor =
  (key: string, problem: string) =>
  (found: readonly string[]): Effect.Effect<void, ToolError> =>
    Arr.match(found, {
      onEmpty: () => Effect.void,
      onNonEmpty: (lines) =>
        pipe(
          lines,
          Arr.map((line) => `${INDENT}${line}`),
          Arr.prepend(`${key}: ${problem}`),
          Arr.join("\n"),
          checksFailed,
          Effect.fail,
        ),
    });

/** @stability experimental */
export const refuseUnknownSettings = (
  key: string,
  config: Fu4Config,
): Effect.Effect<void, ToolError> =>
  pipe(
    namesIn("settings")(config),
    Arr.difference(namesIn("plugins")(config)),
    Arr.dedupe,
    refusedFor(key, "settings の名前が plugins に無い"),
  );

const hasKinds = Schema.is(Schema.NonEmptyArray(Schema.Literals(INPUT_KINDS)));

/** @stability experimental */
export const refuseWithoutKinds = (
  key: string,
  config: Fu4Config,
): Effect.Effect<void, ToolError> =>
  pipe(
    rulesIn(config),
    Arr.filter(([, { meta }]) => !hasKinds(meta.kinds)),
    Arr.map(([id]) => id),
    refusedFor(key, `meta.kinds に ${Arr.join(INPUT_KINDS, "、")} のどれも無いルールがある`),
  );

/** @stability experimental */
export const needingIn = (config: Fu4Config): readonly NeedingRule[] => {
  const enabled = enabledIn(config);
  return pipe(
    rulesIn(config),
    Arr.filter(([id]) => enabled.has(id)),
    Arr.flatMap(([id, { needs }]) =>
      pipe(
        Arr.fromNullishOr(needs),
        Arr.map((given) => ({ id, needs: given })),
      ),
    ),
  );
};

/** @hime5 fu4.refusals.refused */
interface Refused {
  readonly id: string;
  readonly reason: string;
}

const namesOf = (refused: Arr.NonEmptyReadonlyArray<Refused>): string => {
  const { id } = Arr.headNonEmpty(refused);
  const others = Arr.tailNonEmpty(refused);
  if (Arr.isReadonlyArrayEmpty(others)) {
    return id;
  }
  return `${id} と、ほか ${String(others.length)} 件`;
};

/** @stability experimental */
export const refuseNeeding =
  (key: string, rules: readonly NeedingRule[]) =>
  (settings: Readonly<Record<string, unknown>>): Effect.Effect<void, ToolError> =>
    pipe(
      rules,
      Arr.map(({ id, needs }) =>
        pipe(
          needs(settings),
          Option.map((reason) => ({ id, reason })),
        ),
      ),
      Arr.getSomes,
      Arr.groupBy(({ reason }) => reason),
      Rec.values,
      Arr.map((same) => `${namesOf(same)}: ${Arr.headNonEmpty(same).reason}`),
      refusedFor(key, "設定が足りないか間違っていて、動けないルールがある。書いてあるとおりに直す"),
    );

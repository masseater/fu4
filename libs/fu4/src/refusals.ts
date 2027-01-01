import { checksFailed } from "@r_masseater/vpa";
import type { installAll } from "@r_masseater/vpa";
import { Array as Arr, Effect, Option, Record as Rec, Schema, pipe } from "effect";

import { INPUT_KINDS, KEY } from "#/config/index.ts";
import type { ActiveRule, Fu4Config, Rule, RuleContext } from "#/config/index.ts";

type ToolError = Effect.Error<typeof installAll>;

/** @hime5 fu4.refusals.indent */
const INDENT = "  ";

const refusedFor =
  (problem: string) =>
  (found: readonly string[]): Effect.Effect<void, ToolError> =>
    Arr.match(found, {
      onEmpty: () => Effect.void,
      onNonEmpty: (lines) =>
        pipe(
          lines,
          Arr.map((line) => `${INDENT}${line}`),
          Arr.prepend(`${KEY}: ${problem}`),
          Arr.join("\n"),
          checksFailed,
          Effect.fail,
        ),
    });

const layersOf = (config: Fu4Config): readonly Fu4Config[] => [
  ...pipe(config.extends ?? [], Arr.flatMap(layersOf)),
  config,
];

const namesIn =
  (field: "plugins" | "settings") =>
  (layers: readonly Fu4Config[]): readonly string[] =>
    pipe(
      layers,
      Arr.flatMap((layer) => Rec.keys(layer[field] ?? {})),
    );

/** @stability experimental */
export const refuseUnknownSettings = (config: Fu4Config): Effect.Effect<void, ToolError> => {
  const layers = layersOf(config);
  return pipe(
    namesIn("settings")(layers),
    Arr.difference(namesIn("plugins")(layers)),
    Arr.dedupe,
    refusedFor("settings の名前が plugins に無い"),
  );
};

const hasKinds = Schema.is(Schema.NonEmptyArray(Schema.Literals(INPUT_KINDS)));

/** @stability experimental */
export const refuseWithoutKinds = (
  active: readonly ActiveRule<Rule>[],
): Effect.Effect<void, ToolError> =>
  pipe(
    active,
    Arr.filter(({ rule: { meta } }) => !hasKinds(meta.kinds)),
    Arr.map(({ id }) => id),
    refusedFor(`meta.kinds に ${Arr.join(INPUT_KINDS, "、")} のどれも無いルールがある`),
  );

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
export const refuseNeeding = (
  active: readonly ActiveRule<Rule>[],
  settings: RuleContext["settings"],
): Effect.Effect<void, ToolError> =>
  pipe(
    active,
    Arr.map(({ id, rule: { needs = Option.none } }) =>
      Option.map(needs(settings), (reason) => ({ id, reason })),
    ),
    Arr.getSomes,
    Arr.groupBy(({ reason }) => reason),
    Rec.values,
    Arr.map((same) => `${namesOf(same)}: ${Arr.headNonEmpty(same).reason}`),
    refusedFor("設定が足りないか間違っていて、動けないルールがある。書いてあるとおりに直す"),
  );

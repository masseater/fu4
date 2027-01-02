import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AS_RECORDED, verdictOf, zizmorUnits } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { Array as Arr, Effect, ManagedRuntime, Option, Schema, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmorWith } from "./plugin.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-settings.id */
const id = Schema.String;

/** @hime5 fu4-zizmor-audits.test.zizmor-settings.instance */
const Instance = Schema.Struct({ rules: Schema.Unknown });

/** @hime5 fu4-zizmor-audits.test.zizmor-settings.refused-by-fu4 */
const REFUSED_BY_FU4 = [
  "configSchema#1",
  "configSchema#5",
  "configSchema#8",
  "configSchema#9",
  "configSchema#10",
  "configSchema#11",
  "configSchema#12",
  "configSchema#13",
  "configSchema#15",
];

/** @hime5 fu4-zizmor-audits.test.zizmor-settings.config-case */
const ConfigCase = Schema.Struct({ id, instance: Instance, valid: Schema.Boolean });

/** @hime5 fu4-zizmor-audits.test.zizmor-settings.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    configSchema: Schema.Array(ConfigCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

type Case<Kind extends keyof Units> = Units[Kind][number];

const { "unpinned-uses": unpinnedUses } = zizmorWith({}).plugin.rules;

const refusalOf = (settings: unknown): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(unpinnedUses),
    Option.flatMap(({ needs = Option.none }) => needs({ zizmor: settings })),
  );

const configLoaded = (found: Case<"configSchema">): Outcome => ({
  id: found.id,
  want: found.valid,
  have: Option.isNone(refusalOf(found.instance)),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-settings.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("reads every config that zizmor's schema accepts, apart from what would hide a finding", () =>
  Effect.gen(function* matchesZizmorConfig() {
    const units = yield* recorded;
    const outcomes = pipe(units.configSchema, Arr.map(configLoaded));

    expect(verdictOf(REFUSED_BY_FU4)(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

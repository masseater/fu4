import { Effect, Schema } from "effect";

import { fixtureText } from "./recorded.ts";

/** @hime5 fu4-upstream-cases.cases.zizmor-units */
const UNITS = "./fixtures/units.json";

/** @internal */
export const zizmorUnits = Effect.fn(function* zizmorUnits<Units>(
  schema: Schema.Codec<Units, unknown>,
) {
  const text = yield* fixtureText(import.meta.url, UNITS);
  return yield* Schema.decodeEffect(Schema.fromJsonString(schema))(text);
});

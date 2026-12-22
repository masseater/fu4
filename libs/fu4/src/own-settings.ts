import { Schema } from "effect";

/** @hime5 fu4.own-settings.own-schema */
export const OwnSchema = Schema.Struct({
  settings: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
});

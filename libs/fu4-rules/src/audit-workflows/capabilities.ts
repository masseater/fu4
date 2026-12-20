import { Option, Result, Schema } from "effect";

import type { Capability } from "#/audit-workflows/step.ts";
import rows from "#/upstream/zizmor/context-capabilities.json" with { type: "json" };

/** @hime5 fu4-rules.capabilities.rows */
const Rows = Schema.Array(
  Schema.Tuple([Schema.String, Schema.Literals(["arbitrary", "structured", "fixed"])]),
);

/** @hime5 fu4-rules.capabilities.context-capabilities */
const CAPABILITIES: ReadonlyMap<string, Capability> = new Map(
  Result.getOrThrow(Schema.decodeUnknownResult(Rows)(rows)),
);

export const capabilityOf = (pattern: string): Option.Option<Capability> =>
  Option.fromNullishOr(CAPABILITIES.get(pattern));

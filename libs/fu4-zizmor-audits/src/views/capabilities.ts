import rows from "@r_masseater/fu4-github-data/zizmor/context-capabilities.json" with { type: "json" };
import { Option, Result, Schema } from "effect";

/** @hime5 fu4-zizmor-audits.views.capability */
type Capability = "arbitrary" | "structured" | "fixed";

/** @hime5 fu4-zizmor-audits.views.rows */
const Rows = Schema.Array(
  Schema.Tuple([Schema.String, Schema.Literals(["arbitrary", "structured", "fixed"])]),
);

/** @hime5 fu4-zizmor-audits.views.context-capabilities */
const CAPABILITIES: ReadonlyMap<string, Capability> = new Map(
  Result.getOrThrow(Schema.decodeUnknownResult(Rows)(rows)),
);

export const capabilityOf = (pattern: string): Option.Option<Capability> =>
  Option.fromNullishOr(CAPABILITIES.get(pattern));

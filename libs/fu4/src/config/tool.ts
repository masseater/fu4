import type { installAll, mergeOutcomes } from "@r_masseater/vpa";
import type { Effect } from "effect";

/** @stability experimental */
export type Finding = ReturnType<typeof mergeOutcomes>["findings"][number];

/** @stability experimental */
export type ToolError = Effect.Error<typeof installAll>;

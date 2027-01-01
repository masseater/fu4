import { scalarOrVector, string } from "#/decoding/index.ts";

import type { EnvValue, LoE } from "./model.ts";

export const emptyEnv = (): LoE<ReadonlyMap<string, EnvValue>> => ({
  type: "literal",
  value: new Map(),
});

export const strings = scalarOrVector(string);

export const noStrings = (): readonly string[] => [];

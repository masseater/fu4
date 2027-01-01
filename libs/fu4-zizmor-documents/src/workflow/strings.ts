import { scalarOrVector, string } from "#/decoding/index.ts";

export const strings = scalarOrVector(string);

export const noStrings = (): readonly string[] => [];

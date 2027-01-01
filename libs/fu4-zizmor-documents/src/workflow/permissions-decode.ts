import { Record as Rec } from "effect";

import { literal, map, record, untagged } from "#/decoding/index.ts";
import type { Decoder } from "#/decoding/index.ts";

import { PERMISSION_LEVEL } from "./model.ts";
import type { Permissions } from "./model.ts";

const PERMISSION_LEVELS = record(literal(Rec.values(PERMISSION_LEVEL)));

export const permissions: Decoder<Permissions> = untagged<Permissions>(
  map(literal(["read-all", "write-all"]))((base) => ({ type: "base", base })),
  map(PERMISSION_LEVELS)((each) => ({
    type: "explicit",
    permissions: each,
  })),
);

/** @hime5 fu4-zizmor-documents.workflow.default-permissions */
export const DEFAULT_PERMISSIONS: Permissions = { type: "base", base: "default" };

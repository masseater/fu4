import { defineTool } from "@r_masseater/vpa";

import manifest from "#package.json" with { type: "json" };

import { linter } from "./linter.ts";

export const fu4 = defineTool({
  key: "fu4",
  manifest,
  module: import.meta.url,
  settings: linter.settings,
  check: linter.check,
});

export const { definePlugin, defineRule, nativePlugin } = linter;

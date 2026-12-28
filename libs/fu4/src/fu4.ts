import { defineTool } from "@r_masseater/vpa";

import manifest from "#package.json" with { type: "json" };

import { linter } from "./linter.ts";

type Frame = typeof linter;

/** @hime5 fu4.fu4.tool */
const FU4: ReturnType<typeof defineTool<"fu4", Frame["settings"]["Type"], unknown>> = defineTool({
  key: "fu4",
  manifest,
  module: import.meta.url,
  settings: linter.settings,
  check: linter.check,
  rules: linter.rules,
});

/** @stability experimental */
export const fu4 = (): typeof FU4 => FU4;

export const defineRule: Frame["defineRule"] = linter.defineRule;

export const definePlugin: Frame["definePlugin"] = linter.definePlugin;

export const nativePlugin: Frame["nativePlugin"] = linter.nativePlugin;

import { defineTool } from "@r_masseater/vpa";

import { KEY } from "#/config/index.ts";
import manifest from "#package.json" with { type: "json" };

import { linter } from "./linter.ts";

type Frame = typeof linter;

declare module "vite" {
  interface UserConfig {
    readonly fu4?: Frame["settings"]["Type"];
  }
}

/** @hime5 fu4.fu4.tool */
const FU4: ReturnType<typeof defineTool<typeof KEY, Frame["settings"]["Type"], unknown>> =
  defineTool({
    key: KEY,
    manifest,
    module: import.meta.url,
    settings: linter.settings,
    check: linter.check,
    rules: linter.rules,
    takes: "pathspecs",
    fixes: true,
  });

/** @stability experimental */
export const fu4 = (): typeof FU4 => FU4;

export const defineRule: Frame["defineRule"] = linter.defineRule;

export const definePlugin: Frame["definePlugin"] = linter.definePlugin;

export const nativePlugin: Frame["nativePlugin"] = linter.nativePlugin;

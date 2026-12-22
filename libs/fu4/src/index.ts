import type { linter } from "./linter.ts";

declare module "vite" {
  interface UserConfig {
    readonly fu4?: (typeof linter)["settings"]["Type"];
  }
}

export { fu4, definePlugin, defineRule, nativePlugin } from "./fu4.ts";
export { lintText } from "./lint-text.ts";
export { lineStartsOf } from "#/source/index.ts";
export { inputKind, scriptLanguage, yamlKind, yamlStyle } from "#/config/index.ts";

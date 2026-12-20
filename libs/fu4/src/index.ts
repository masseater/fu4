import type { Fu4Config } from "#/config/index.ts";

declare module "vite" {
  interface UserConfig {
    readonly fu4?: Fu4Config;
  }
}

export { fu4, definePlugin, defineRule, nativePlugin } from "./fu4.ts";
export { lintText } from "./lint-text.ts";
export type { LintTextInput } from "./lint-text.ts";
export { lineStartsOf } from "#/source/index.ts";
export { Fu4Error } from "#/errors.ts";
export {
  INPUT_KIND,
  INPUT_KINDS,
  SCRIPT_LANGUAGE,
  YAML_KIND,
  YAML_KINDS,
  YAML_STYLE,
  YAML_STYLES,
} from "#/config/index.ts";
export type {
  Diagnostic,
  Fu4Config,
  InputKind,
  OwnSettings,
  Override,
  ParseError,
  Plugin,
  Position,
  Project,
  Report,
  Rule,
  RuleContext,
  RuleEntry,
  RuleOptions,
  ScriptLanguage,
  Source,
  SyntaxNode,
  YamlKind,
  YamlNode,
  YamlStyle,
} from "#/config/index.ts";

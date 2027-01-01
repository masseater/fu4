import { inputKind, scriptLanguage, yamlKind, yamlStyle } from "@r_masseater/fu4";
import type { definePlugin, defineRule, fu4 } from "@r_masseater/fu4";

export { definePlugin, defineRule, lineStartsOf } from "@r_masseater/fu4";

/** @hime5 fu4-rule-kit.engine.input-kind */
export const INPUT_KIND = inputKind();

/** @hime5 fu4-rule-kit.engine.script-language */
export const SCRIPT_LANGUAGE = scriptLanguage();

/** @hime5 fu4-rule-kit.engine.yaml-kind */
export const YAML_KIND = yamlKind();

/** @hime5 fu4-rule-kit.engine.yaml-style */
export const YAML_STYLE = yamlStyle();

export type Rule = Parameters<typeof defineRule>[0];

export type Plugin = Parameters<typeof definePlugin>[0];

export type RuleContext = Parameters<Rule["check"]>[0];

export type InputKind = RuleContext["kind"];

export type Source = RuleContext["source"];

export type Project = RuleContext["project"];

export type YamlNode = NonNullable<Source["yaml"]>;

export type YamlKind = YamlNode["kind"];

export type SyntaxNode = NonNullable<Source["syntax"]>;

export type Position = ReturnType<Source["positionOf"]>;

export type ScriptLanguage = Parameters<RuleContext["parseScript"]>[0];

export type Fu4Config = ReturnType<typeof fu4>["settings"]["Type"];

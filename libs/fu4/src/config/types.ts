import type { defineLinter } from "@r_masseater/vpa-lintframe";
import type { Effect, Option } from "effect";

import type { OwnSchema } from "#/own-settings.ts";

type RuleMeta = Parameters<ReturnType<typeof defineLinter>["defineRule"]>[0];

type RuleOptions = Effect.Success<
  ReturnType<ReturnType<typeof defineLinter>["resolve"]>
>[number]["options"];

/** @hime5 fu4.config-types.position */
export interface Position {
  readonly line: number;
  readonly column: number;
}

/** @hime5 fu4.config-types.yaml-kind-by-name */
export const YAML_KIND = {
  scalar: "scalar",
  sequence: "sequence",
  mapping: "mapping",
  alias: "alias",
} as const;

export const yamlKind = (): typeof YAML_KIND => YAML_KIND;

export const YAML_KINDS = [
  YAML_KIND.scalar,
  YAML_KIND.sequence,
  YAML_KIND.mapping,
  YAML_KIND.alias,
] as const;

export type YamlKind = (typeof YAML_KINDS)[number];

/** @hime5 fu4.config-types.yaml-style-by-name */
export const YAML_STYLE = {
  plain: "plain",
  singleQuoted: "single-quoted",
  doubleQuoted: "double-quoted",
  literal: "literal",
  folded: "folded",
} as const;

export const yamlStyle = (): typeof YAML_STYLE => YAML_STYLE;

export const YAML_STYLES = [
  YAML_STYLE.plain,
  YAML_STYLE.singleQuoted,
  YAML_STYLE.doubleQuoted,
  YAML_STYLE.literal,
  YAML_STYLE.folded,
] as const;

export type YamlStyle = (typeof YAML_STYLES)[number];

/** @hime5 fu4.config-types.yaml-node */
export interface YamlNode {
  readonly id: number;
  readonly kind: YamlKind;
  readonly tag: string;
  readonly value: string;
  readonly style: YamlStyle;
  readonly line: number;
  readonly column: number;
  readonly start: number;
  readonly end: number;
  readonly children: readonly YamlNode[];
}

/** @hime5 fu4.config-types.syntax-node */
export interface SyntaxNode {
  readonly id: number;
  readonly type: string;
  readonly named: boolean;
  readonly isError: boolean;
  readonly hasError: boolean;
  readonly isMissing: boolean;
  readonly isExtra: boolean;
  readonly start: number;
  readonly end: number;
  readonly field: string | undefined;
  readonly parent: SyntaxNode | undefined;
  readonly children: readonly SyntaxNode[];
  readonly namedChildren: readonly SyntaxNode[];
  readonly text: string;
}

/** @hime5 fu4.config-types.parse-error */
export interface ParseError {
  readonly line: number;
  readonly column: number;
  readonly message: string;
}

/** @hime5 fu4.config-types.source */
export interface Source {
  readonly text: string;
  readonly yaml: YamlNode | undefined;
  readonly syntax: SyntaxNode | undefined;
  readonly errors: readonly ParseError[];
  readonly lines: readonly string[];
  readonly positionOf: (offset: number) => Position;
}

/** @hime5 fu4.config-types.input-kind-by-name */
export const INPUT_KIND = {
  workflow: "workflow",
  action: "action",
  dependabot: "dependabot",
  "pre-commit": "pre-commit",
} as const;

export const inputKind = (): typeof INPUT_KIND => INPUT_KIND;

export const INPUT_KINDS = [
  INPUT_KIND.workflow,
  INPUT_KIND.action,
  INPUT_KIND.dependabot,
  INPUT_KIND["pre-commit"],
] as const;

export type InputKind = (typeof INPUT_KINDS)[number];

/** @hime5 fu4.config-types.script-language-by-name */
export const SCRIPT_LANGUAGE = { bash: "bash", powershell: "powershell" } as const;

export const scriptLanguage = (): typeof SCRIPT_LANGUAGE => SCRIPT_LANGUAGE;

export type ScriptLanguage = (typeof SCRIPT_LANGUAGE)[keyof typeof SCRIPT_LANGUAGE];

/** @hime5 fu4.config-types.report */
export interface Report {
  readonly message: string;
  readonly line: number;
  readonly column: number;
  readonly length?: number;
  readonly fix?: { readonly start: number; readonly end: number; readonly text: string };
}

/** @hime5 fu4.config-types.project */
export interface Project {
  readonly root: string;
  readonly exists: (path: string) => boolean;
  readonly read: (path: string) => Option.Option<string>;
  readonly parse: (path: string) => Option.Option<Source>;
}

/** @hime5 fu4.config-types.rule-context */
export interface RuleContext {
  readonly filename: string;
  readonly kind: InputKind;
  readonly source: Source;
  readonly options: RuleOptions;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly project: Project;
  readonly parseScript: (language: ScriptLanguage, text: string) => Source;
  readonly parseYaml: (text: string) => Source;
  readonly report: (report: Report) => void;
}

/** @hime5 fu4.config-types.rule */
export interface Rule extends RuleMeta {
  readonly meta: RuleMeta["meta"] & {
    readonly kinds: readonly InputKind[];
    readonly phase?: number | undefined;
    readonly docs?: string | undefined;
  };
  readonly needs?: (settings: RuleContext["settings"]) => Option.Option<string>;
  readonly check: (context: RuleContext) => void | Effect.Effect<void>;
}

export type Fu4Config = ReturnType<
  typeof defineLinter<Rule, typeof OwnSchema.fields>
>["settings"]["Type"];

/** @hime5 fu4.config-types.diagnostic */
export interface Diagnostic {
  readonly path: string;
  readonly line: number;
  readonly column: number;
  readonly length?: number | undefined;
  readonly rule: string;
  readonly message: string;
  readonly fix?: { readonly range: readonly [number, number]; readonly text: string } | undefined;
}

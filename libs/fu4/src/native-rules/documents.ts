import { Array as Arr, Option, pipe } from "effect";

import type { InputKind, ParseError, Source, SyntaxNode, YamlNode } from "#/config/index.ts";

/** @hime5 fu4.native-read.yaml-json */
export interface YamlJson {
  readonly kind: string;
  readonly tag: string;
  readonly value: string;
  readonly style: string;
  readonly line: number;
  readonly column: number;
  readonly start: number;
  readonly end: number;
  readonly children: readonly YamlJson[];
}

/** @hime5 fu4.native-read.syntax-json */
export interface SyntaxJson {
  readonly type: string;
  readonly named: boolean;
  readonly flags: { readonly error: boolean; readonly missing: boolean; readonly extra: boolean };
  readonly start: number;
  readonly end: number;
  readonly field?: string | undefined;
  readonly children: readonly SyntaxJson[];
}

/** @hime5 fu4.native-read.document */
export interface Document {
  readonly path: string;
  readonly kind: InputKind;
  readonly errors: readonly ParseError[];
  readonly yaml?: YamlJson | undefined;
  readonly syntax?: SyntaxJson | undefined;
}

/** @hime5 fu4.native-read.document-input */
export interface DocumentInput {
  readonly path: string;
  readonly kind: InputKind;
  readonly source: Source;
}

const yamlJson = (node: YamlNode): YamlJson => ({
  kind: node.kind,
  tag: node.tag,
  value: node.value,
  style: node.style,
  line: node.line,
  column: node.column,
  start: node.start,
  end: node.end,
  children: pipe(node.children, Arr.map(yamlJson)),
});

const syntaxJson = (node: SyntaxNode): SyntaxJson => ({
  type: node.type,
  named: node.named,
  flags: { error: node.isError, missing: node.isMissing, extra: node.isExtra },
  start: node.start,
  end: node.end,
  field: node.field,
  children: pipe(node.children, Arr.map(syntaxJson)),
});

export const documentOf = ({ path, kind, source }: DocumentInput): Document => ({
  path,
  kind,
  errors: source.errors,
  yaml: pipe(Option.fromUndefinedOr(source.yaml), Option.map(yamlJson), Option.getOrUndefined),
  syntax: pipe(
    Option.fromUndefinedOr(source.syntax),
    Option.map(syntaxJson),
    Option.getOrUndefined,
  ),
});

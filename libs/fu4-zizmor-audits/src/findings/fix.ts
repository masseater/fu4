import type { SyntaxNode } from "@r_masseater/fu4-rule-kit/engine";
import { queryExact } from "@r_masseater/fu4-rule-kit/yamlpath";
import type { Document, Route } from "@r_masseater/fu4-rule-kit/yamlpath";
import { lineStartAt } from "@r_masseater/quinvaro";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { locateWithin, subfeature } from "#/subfeature/index.ts";

import type { Edit, FindingDraft, Fixer } from "./model.ts";

/** @hime5 fu4-zizmor-audits.findings.quotes */
const QUOTES: ReadonlyMap<string, string> = new Map([
  ["plain_scalar", ""],
  ["single_quote_scalar", "'"],
  ["double_quote_scalar", '"'],
]);

/** @hime5 fu4-zizmor-audits.findings.not-content */
const NOT_CONTENT: ReadonlySet<string> = new Set(["anchor", "comment", "tag"]);

/** @hime5 fu4-zizmor-audits.findings.line-end */
const LINE_END = /\r?\n|$/u;

/** @hime5 fu4-zizmor-audits.findings.windows-line-break */
const WINDOWS_LINE_BREAK = "\r\n";

/** @hime5 fu4-zizmor-audits.findings.line-break */
const LINE_BREAK = "\n";

/** @hime5 fu4-zizmor-audits.findings.block-header */
const BLOCK_HEADER = /^(?<style>[|>]\d?)\+?(?=\s)/u;

/** @hime5 fu4-zizmor-audits.findings.start */
const START = 0;

const valueAt =
  (route: Route): ((document: Document) => Option.Option<SyntaxNode>) =>
  (document) =>
    pipe(
      queryExact(document)(route),
      Result.getOrElse(() => Option.none<SyntaxNode>()),
      Option.filter(() => Arr.isReadonlyArrayEmpty(document.anchors)),
    );

const contentAt =
  (route: Route): ((document: Document) => Option.Option<SyntaxNode>) =>
  (document) =>
    pipe(
      valueAt(route)(document),
      Option.flatMap((node) =>
        Arr.findFirst(node.namedChildren, (child) => !NOT_CONTENT.has(child.type)),
      ),
    );

export const fixedBy =
  (fix: Fixer) =>
  (draft: FindingDraft): FindingDraft => ({ ...draft, fix: Option.some(fix) });

export const replaceValue =
  (route: Route, text: string): Fixer =>
  (document) =>
    pipe(
      contentAt(route)(document),
      Option.flatMap((node) =>
        Option.map(Option.fromNullishOr(QUOTES.get(node.type)), ({ length }) => ({
          start: node.start + length,
          end: node.end - length,
          text,
        })),
      ),
    );

export const rewriteWithin =
  (route: Route, from: string, to: (written: string) => string): Fixer =>
  (document) =>
    pipe(
      valueAt(route)(document),
      Option.flatMap((node) =>
        pipe(
          locateWithin(subfeature(from))(node.text),
          Option.map(({ start, end }) => ({
            start: node.start + start,
            end: node.start + end,
            text: to(Str.slice(start, end)(node.text)),
          })),
        ),
      ),
    );

export const stripLastLineBreak =
  (route: Route): Fixer =>
  (document) =>
    pipe(
      contentAt(route)(document),
      Option.flatMap((node) =>
        pipe(
          Option.fromNullishOr(BLOCK_HEADER.exec(node.text)),
          Option.map(([header]) => ({
            start: node.start,
            end: node.start + header.length,
            text: `${Str.replace("+", "")(header)}-`,
          })),
        ),
      ),
    );

const lineBreakOf = (text: string): string => {
  if (Str.includes(WINDOWS_LINE_BREAK)(text)) {
    return WINDOWS_LINE_BREAK;
  }
  return LINE_BREAK;
};

/** @hime5 fu4-zizmor-audits.findings.keys */
type Keys = Arr.NonEmptyReadonlyArray<string>;

const blockLines = ([key, ...inner]: Keys, value: string): readonly string[] => {
  if (Arr.isReadonlyArrayNonEmpty(inner)) {
    return [
      `${key}:`,
      ...pipe(
        blockLines(inner, value),
        Arr.map((line) => `  ${line}`),
      ),
    ];
  }
  return [`${key}: ${value}`];
};

const flowEntry = ([key, ...inner]: Keys, value: string): string => {
  if (Arr.isReadonlyArrayNonEmpty(inner)) {
    return `${key}: { ${flowEntry(inner, value)} }`;
  }
  return `${key}: ${value}`;
};

const addedToBlock =
  (text: string, lines: readonly string[]) =>
  (node: SyntaxNode): Edit => {
    const indent = Str.repeat(node.start - lineStartAt(text, node.start))(" ");
    const written = Str.trimEnd(Str.slice(START, node.end)(text)).length;
    const at = pipe(
      Str.slice(written)(text),
      Str.search(LINE_END),
      Option.match({ onNone: () => text.length, onSome: (offset) => written + offset }),
    );
    const lineBreak = lineBreakOf(text);
    return {
      start: at,
      end: at,
      text: Arr.join(
        pipe(
          lines,
          Arr.map((line) => `${lineBreak}${indent}${line}`),
        ),
        "",
      ),
    };
  };

const addedToFlow =
  (entry: string) =>
  (node: SyntaxNode): Edit =>
    Option.match(Arr.last(node.namedChildren), {
      onNone: () => ({ start: node.start, end: node.end, text: `{ ${entry} }` }),
      onSome: ({ end }) => ({ start: end, end, text: `, ${entry}` }),
    });

const addedTo =
  (document: Document, keys: Keys, value: string) =>
  (node: SyntaxNode): Option.Option<Edit> => {
    if (node.type === "block_mapping") {
      const lines = blockLines(keys, value);
      return Option.some(addedToBlock(document.text, lines)(node));
    }
    if (node.type !== "flow_mapping" || Str.includes(LINE_BREAK)(node.text)) {
      return Option.none();
    }
    const entry = flowEntry(keys, value);
    return Option.some(addedToFlow(entry)(node));
  };

const isMissing =
  (route: Route) =>
  (document: Document): boolean =>
    Result.isFailure(queryExact(document)(route));

export const addKeys =
  (route: Route, keys: Keys, value: string): Fixer =>
  (document) =>
    pipe(
      contentAt(route)(document),
      Option.filter(() => isMissing([...route, Arr.headNonEmpty(keys)])(document)),
      Option.flatMap(addedTo(document, keys, value)),
    );

import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";
import type { HttpClient } from "effect/http";
import type { TableRow } from "mdast";

import { codeAt, parseMarkdown, renderDocs } from "./docs-text/index.ts";
import type { GenerateDataError } from "./errors.ts";
import { fetchText } from "./fetch.ts";
import { CONTEXTS, RUNNER_GITHUB_CONTEXT } from "./sources.ts";

/** @hime5 fu4-github-data.generate-data.path-separator */
const SEPARATOR = ".";

/** @hime5 fu4-github-data.generate-data.path-column */
const PATH_COLUMN = 0;

/** @hime5 fu4-github-data.generate-data.type-column */
const TYPE_COLUMN = 1;

/** @hime5 fu4-github-data.generate-data.top-level */
const TOP_LEVEL = 1;

/** @hime5 fu4-github-data.generate-data.github-context */
const GITHUB = "github";

/** @hime5 fu4-github-data.generate-data.allowlisted-type */
const ALLOWLISTED_TYPE = "string" as const;

/** @hime5 fu4-github-data.generate-data.allowlist-marker */
const ALLOWLIST_MARKER = "_contextEnvAllowlist";

/** @hime5 fu4-github-data.generate-data.open-brace */
const OPEN_BRACE = "{";

/** @hime5 fu4-github-data.generate-data.close-brace */
const CLOSE_BRACE = "}";

/** @hime5 fu4-github-data.generate-data.quote */
const QUOTE = '"';

/** @hime5 fu4-github-data.generate-data.parity */
const PARITY = 2;

/** @hime5 fu4-github-data.generate-data.quoted-remainder */
const QUOTED = 1;

/** @hime5 fu4-github-data.generate-data.contexts-start */
const START = 0;

/** @hime5 fu4-github-data.generate-data.context-tree */
export interface ContextTree {
  readonly [key: string]: string | ContextTree;
}

/** @hime5 fu4-github-data.generate-data.row */
type Row = readonly [readonly string[], string];

const splitPath = Str.split(SEPARATOR);

const rowOf = (row: TableRow): Option.Option<Row> =>
  Option.all([pipe(codeAt(PATH_COLUMN)(row), Option.map(splitPath)), codeAt(TYPE_COLUMN)(row)]);

/** @hime5 fu4-github-data.generate-data.type-name */
const TYPE_NAME = /^[a-z]+$/u;

/** @hime5 fu4-github-data.generate-data.parent-segment */
const PARENT_SEGMENT = 1;

/** @hime5 fu4-github-data.generate-data.heading-row */
const HEADING_ROW = 1;

/** @hime5 fu4-github-data.generate-data.after-last-quote */
const AFTER_LAST_QUOTE = 1;

const treeOf = (rows: readonly Row[]): ContextTree =>
  pipe(
    rows,
    Arr.groupBy(([path]) => Arr.join(Arr.take(path, PARENT_SEGMENT), SEPARATOR)),
    Rec.map((group): string | ContextTree => {
      const deeper = pipe(
        group,
        Arr.filter(([path]) => path.length > TOP_LEVEL),
        Arr.map(([path, type]): Row => [Arr.drop(path, PARENT_SEGMENT), type]),
      );
      if (Arr.isReadonlyArrayNonEmpty(deeper)) {
        return treeOf(deeper);
      }
      return Arr.headNonEmpty(group)[TYPE_COLUMN];
    }),
  );

const documentedRows = (source: string): readonly Row[] =>
  pipe(
    parseMarkdown(source).children,
    Arr.filter((node) => node.type === "table"),
    Arr.flatMap((table) => Arr.drop(table.children, HEADING_ROW)),
    Arr.map(rowOf),
    Arr.getSomes,
    Arr.filter(([path, type]) => path.length > TOP_LEVEL && TYPE_NAME.test(type)),
  );

const allowlistBody = (source: string): Option.Option<string> =>
  pipe(
    Str.indexOf(ALLOWLIST_MARKER)(source),
    Option.flatMap((marker) => {
      const afterMarker = Str.slice(marker + ALLOWLIST_MARKER.length)(source);
      return pipe(
        Str.indexOf(OPEN_BRACE)(afterMarker),
        Option.flatMap((open) => {
          const afterOpen = Str.slice(open + OPEN_BRACE.length)(afterMarker);
          return pipe(
            Str.indexOf(CLOSE_BRACE)(afterOpen),
            Option.map((close) => Str.slice(START, close)(afterOpen)),
          );
        }),
      );
    }),
  );

const quotedStrings = (body: string): readonly string[] =>
  pipe(
    Str.split(body, QUOTE),
    Arr.dropRight(AFTER_LAST_QUOTE),
    Arr.filter((part, index) => index % PARITY === QUOTED && Str.isNonEmpty(part)),
  );

const runnerRows = (source: string): readonly Row[] =>
  pipe(
    allowlistBody(source),
    Option.map(quotedStrings),
    Option.getOrElse(Arr.empty<string>),
    Arr.map((name): Row => [[GITHUB, name], ALLOWLISTED_TYPE]),
  );

/**
 * @hime5 fu4-github-data.generate-data.contexts
 * @internal
 */
export const contexts: Effect.Effect<ContextTree, GenerateDataError, HttpClient.HttpClient> =
  Effect.gen(function* contexts() {
    const [docs, runner] = yield* Effect.all(
      [renderDocs(CONTEXTS), fetchText(RUNNER_GITHUB_CONTEXT)],
      { concurrency: "unbounded" },
    );
    return treeOf([...documentedRows(docs), ...runnerRows(runner)]);
  });

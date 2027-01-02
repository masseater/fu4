import { EXPRESSION_OPEN } from "@r_masseater/fu4-rule-kit/expression-fence";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Option, pipe, String as Str } from "effect";

import { mapChecked, sound } from "./checked.ts";
import type { Checked } from "./checked.ts";
import type { ExprEnv, Typed } from "./env.ts";
import type { Start } from "./locate.ts";
import { checkSource } from "./source.ts";
import type { Semantics, Site } from "./source.ts";

/** @hime5 fu4-actionlint-rules.expression.empty-length */
const EMPTY_LENGTH = 0;

/** @hime5 fu4-actionlint-rules.expression.text-start */
const TEXT_START = 0;

/** @hime5 fu4-actionlint-rules.expression.cursor */
interface Cursor {
  readonly rest: string;
  readonly offset: number;
}

/** @hime5 fu4-actionlint-rules.expression.scanned */
type Scanned =
  | { readonly kind: "end" }
  | { readonly kind: "invalid" }
  | { readonly kind: "empty" }
  | { readonly kind: "typed"; readonly typed: Typed; readonly cursor: Cursor };

/** @hime5 fu4-actionlint-rules.expression.scan */
interface Scan {
  readonly env: ExprEnv;
  readonly site: Site;
  readonly text: Text;
}

/** @hime5 fu4-actionlint-rules.expression.start-cursor */
const START: Cursor = { rest: "", offset: TEXT_START };

const startAt =
  (text: Text) =>
  (offset: number): Start => ({ text, offset });

const scannedAt =
  ({ env, text }: Scan, cursor: Cursor, open: number) =>
  ({ type, offset: length }: Semantics): Scanned => {
    if (Option.isNone(type)) {
      return { kind: "invalid" };
    }
    if (length === EMPTY_LENGTH) {
      return { kind: "empty" };
    }
    const inner = open + EXPRESSION_OPEN.length;
    return {
      kind: "typed",
      typed: {
        ...env.locate(startAt(text)(cursor.offset + open))({
          offset: TEXT_START,
          length: EXPRESSION_OPEN.length + length,
        }),
        type: type.value,
      },
      cursor: {
        rest: Str.slice(inner + length)(cursor.rest),
        offset: cursor.offset + inner + length,
      },
    };
  };

const scanAt = (scan: Scan, cursor: Cursor, open: number): Checked<Scanned> => {
  const { env, site, text } = scan;
  const inner = open + EXPRESSION_OPEN.length;
  return pipe(
    checkSource(env)(site)(Str.slice(inner)(cursor.rest), startAt(text)(cursor.offset + inner)),
    mapChecked(scannedAt(scan, cursor, open)),
  );
};

const scanNext =
  (scan: Scan) =>
  (cursor: Cursor): Checked<Scanned> =>
    Option.match(Str.indexOf(EXPRESSION_OPEN)(cursor.rest), {
      onNone: () => sound<Scanned>({ kind: "end" }),
      onSome: (open) => scanAt(scan, cursor, open),
    });

const finish = (scanned: Scanned, typed: readonly Typed[]): Option.Option<readonly Typed[]> => {
  if (scanned.kind === "invalid") {
    return Option.none();
  }
  if (scanned.kind === "empty") {
    return Option.some([]);
  }
  return Option.some(typed);
};

export const checkExprsIn =
  (env: ExprEnv) =>
  (site: Site) =>
  (text: Text): Checked<Option.Option<readonly Typed[]>> => {
    const advance = scanNext({ env, site, text });
    const typed: Typed[] = [];
    let scanned = advance({ ...START, rest: text.value });
    while (scanned.value.kind === "typed") {
      typed.push(scanned.value.typed);
      scanned = advance(scanned.value.cursor);
    }
    return { value: finish(scanned.value, typed), findings: scanned.findings };
  };

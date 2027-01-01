import type { AvailabilityKey } from "@r_masseater/fu4-expression-checker/availability";
import { checkerOf } from "@r_masseater/fu4-expression-checker/checker";
import { parse } from "@r_masseater/fu4-expression-checker/syntax";
import type { Expr, ExprError } from "@r_masseater/fu4-expression-checker/syntax";
import type { ExprType } from "@r_masseater/fu4-expression-checker/types";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Array as Arr, Option, Result, String as Str } from "effect";

import type { ExprEnv, Typed, Vars } from "./env.ts";
import type { Start } from "./locate.ts";

/** @hime5 fu4-actionlint-rules.expression.expression-open */
const OPEN = "${{";

/** @hime5 fu4-actionlint-rules.expression.zero-offset */
const NONE = 0;

/** @hime5 fu4-actionlint-rules.expression.key */
export type Key = AvailabilityKey | "";

/** @hime5 fu4-actionlint-rules.expression.site */
export interface Site {
  readonly untrusted: boolean;
  readonly key: Key;
}

export const report =
  (env: ExprEnv) =>
  (start: Start) =>
  (error: ExprError): void => {
    env.fail(env.locate(start)(error), error.message);
  };

const prepare = (checker: ReturnType<typeof checkerOf>, vars: Vars): void => {
  for (const [name, type] of [
    ["matrix", vars.matrix],
    ["steps", vars.steps],
    ["needs", vars.needs],
    ["jobs", vars.jobs],
  ] as const) {
    for (const found of Option.toArray(type)) {
      checker.setVar(name, found);
    }
  }
  for (const found of Option.toArray(vars.secrets)) {
    checker.updateSecrets(found);
  }
  for (const found of Option.toArray(vars.inputs)) {
    checker.updateInputs(found);
  }
  for (const found of Option.toArray(vars.dispatchInputs)) {
    checker.updateDispatchInputs(found);
  }
};

export const checkNode =
  (env: ExprEnv) =>
  (site: Site) =>
  (expr: Expr, start: Start): Option.Option<ExprType> => {
    const checker = checkerOf({ untrusted: site.untrusted, configVars: env.configVars });
    prepare(checker, env.vars());
    if (site.key !== "") {
      checker.setKey(site.key);
    }
    const checked = checker.check(expr);
    for (const error of checked.errors) {
      report(env)(start)(error);
    }
    return Option.liftPredicate(checked.type, () => Arr.isReadonlyArrayEmpty(checked.errors));
  };

/** @hime5 fu4-actionlint-rules.expression.semantics */
export interface Semantics {
  readonly type: Option.Option<ExprType>;
  readonly offset: number;
}

export const checkSource =
  (env: ExprEnv) =>
  (site: Site) =>
  (source: string, start: Start): Semantics => {
    const parsed = parse(source);
    if (Result.isFailure(parsed.result)) {
      report(env)(start)(parsed.result.failure);
      return { type: Option.none(), offset: parsed.offset };
    }
    return { type: checkNode(env)(site)(parsed.result.success, start), offset: parsed.offset };
  };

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
const START: Cursor = { rest: "", offset: NONE };

const startAt =
  (text: Text) =>
  (offset: number): Start => ({ text, offset });

const scanAt = ({ env, site, text }: Scan, cursor: Cursor, open: number): Scanned => {
  const inner = open + OPEN.length;
  const rest = Str.slice(inner)(cursor.rest);
  const offset = cursor.offset + inner;
  const checked = checkSource(env)(site)(rest, startAt(text)(offset));
  if (Option.isNone(checked.type)) {
    return { kind: "invalid" };
  }
  if (checked.offset === NONE) {
    return { kind: "empty" };
  }
  return {
    kind: "typed",
    typed: {
      ...env.locate(startAt(text)(cursor.offset + open))({
        offset: NONE,
        length: OPEN.length + checked.offset,
      }),
      type: checked.type.value,
    },
    cursor: { rest: Str.slice(checked.offset)(rest), offset: offset + checked.offset },
  };
};

const scanNext =
  (scan: Scan) =>
  (cursor: Cursor): Scanned =>
    Option.match(Str.indexOf(OPEN)(cursor.rest), {
      onNone: (): Scanned => ({ kind: "end" }),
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
  (text: Text): Option.Option<readonly Typed[]> => {
    const advance = scanNext({ env, site, text });
    const typed: Typed[] = [];
    let scanned = advance({ ...START, rest: text.value });
    while (scanned.kind === "typed") {
      typed.push(scanned.typed);
      scanned = advance(scanned.cursor);
    }
    return finish(scanned, typed);
  };

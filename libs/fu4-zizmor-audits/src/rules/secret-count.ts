import type { ContextExpr, Spanned } from "@r_masseater/fu4-expression-tree/model";
import { Array as Arr, Boolean as Bool, Match, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { parsedFenced, spanLocation, supportsTemplates } from "#/expressions/index.ts";
import { SEVERITY, atRaw, confidence, finding, severity } from "#/findings/index.ts";

/** @hime5 fu4-zizmor-audits.rules.count */
export type Count = (spanned: Spanned) => number;

/** @hime5 fu4-zizmor-audits.rules.secret-counter */
export interface SecretCounter {
  readonly ident: string;
  readonly desc: string;
  readonly message: string;
  readonly func: string;
  readonly hits: (arg: Spanned) => boolean;
  readonly context: (count: Count) => (expr: ContextExpr) => number;
}

/** @hime5 fu4-zizmor-audits.rules.secret-count-none */
const NONE = 0;

/** @hime5 fu4-zizmor-audits.rules.secret-count-one */
const ONE = 1;

const none = (): number => NONE;

export const total =
  (count: Count) =>
  (items: readonly Spanned[]): number =>
    Arr.reduce(items, NONE, (sum, item) => sum + count(item));

const counted = ({ func, hits, context }: SecretCounter): Count => {
  const count: Count = (spanned) =>
    Match.value(spanned.expr).pipe(
      Match.discriminatorsExhaustive("type")({
        literal: none,
        star: none,
        identifier: none,
        call: (expr) =>
          Bool.match(expr.func === func && pipe(expr.args, Arr.some(hits)), {
            onTrue: () => ONE,
            onFalse: () => total(count)(expr.args),
          }),
        index: (expr) => count(expr.inner),
        not: (expr) => count(expr.inner),
        context: context(count),
        binary: (expr) => count(expr.lhs) + count(expr.rhs),
      }),
    );
  return count;
};

export const secretAudit = (counter: SecretCounter): Audit => {
  const meta = { ident: counter.ident, desc: counter.desc } as const;
  const count = counted(counter);
  return {
    ...meta,
    raw: (input): Drafts => {
      if (!supportsTemplates(input)) {
        return [];
      }
      return Arr.flatMap(parsedFenced(input), (span) =>
        Array.from({ length: count(span.parsed) }, () =>
          pipe(
            finding(meta),
            confidence(SEVERITY.high),
            severity(SEVERITY.medium),
            atRaw(spanLocation(input)(counter.message)(span)),
          ),
        ),
      );
    },
  };
};

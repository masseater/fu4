import type { Spanned } from "@r_masseater/fu4-expression-tree/model";
import { Array as Arr, Match, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { conditionBare, parseBare } from "#/expressions/index.ts";
import { annotated, atPath, finding, primary, withKeys } from "#/findings/index.ts";
import { jobConditions } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.unsound-contains-meta */
const meta = { ident: "unsound-contains", desc: "unsound contains condition" } as const;

/** @hime5 fu4-zizmor-audits.rules.found */
type Found = readonly string[];

const isStringLiteral = (spanned: Spanned): boolean =>
  spanned.expr.type === "literal" && spanned.expr.literal.kind === "string";

/** @hime5 fu4-zizmor-audits.rules.pair */
type Pair = readonly [Spanned, Spanned];

const pairWith =
  (first: Spanned) =>
  (rest: readonly Spanned[]): Option.Option<Pair> =>
    Arr.match(rest, {
      onEmpty: () => Option.none(),
      onNonEmpty: ([second, ...more]) => {
        const pair: Pair = [first, second];
        return Option.liftPredicate(pair, () => Arr.isReadonlyArrayEmpty(more));
      },
    });

const pairOf = (args: readonly Spanned[]): Option.Option<Pair> =>
  Arr.match(args, {
    onEmpty: () => Option.none(),
    onNonEmpty: ([first, ...rest]) => pairWith(first)(rest),
  });

const contextAt = (second: Spanned): Found => {
  if (second.expr.type !== "context") {
    return [];
  }
  return [second.origin.raw];
};

const containsCheck = (args: readonly Spanned[]): Found =>
  pipe(
    pairOf(args),
    Option.filter(([first]) => isStringLiteral(first)),
    Option.map(([, second]) => contextAt(second)),
    Option.getOrElse((): Found => []),
  );

const none = (): Found => [];

const walk = (spanned: Spanned): Found =>
  Match.value(spanned.expr).pipe(
    Match.discriminatorsExhaustive("type")({
      literal: none,
      star: none,
      identifier: none,
      call: (expr) => {
        const found = containsCheck(expr.args);
        if (expr.func === "contains" && Arr.isReadonlyArrayNonEmpty(found)) {
          return found;
        }
        return pipe(expr.args, Arr.flatMap(walk));
      },
      context: (expr) => pipe(expr.parts, Arr.flatMap(walk)),
      index: (expr) => walk(expr.inner),
      not: (expr) => walk(expr.inner),
      binary: (expr) => [...walk(expr.lhs), ...walk(expr.rhs)],
    }),
  );

const unsound = (raw: string): readonly string[] =>
  pipe(parseBare(conditionBare(raw)), Option.toArray, Arr.flatMap(walk));

/** @hime5 fu4-zizmor-audits.rules.unsound-contains-audit */
export const unsoundContains: Audit = {
  ...meta,
  normalJob: (job) =>
    Arr.flatMap(jobConditions(job), ([condition, location]) => {
      if (condition.type === "expr") {
        return Arr.map(unsound(condition.raw), (context) =>
          pipe(
            finding(meta),
            atPath(
              location,
              withKeys("if"),
              primary,
              annotated(
                `contains(..) condition can be bypassed if attacker can control '${context}'`,
              ),
            ),
          ),
        );
      }
      return [];
    }),
};

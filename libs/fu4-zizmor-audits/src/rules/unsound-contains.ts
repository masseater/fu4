import { childrenOf } from "@r_masseater/fu4-expression-tree/contexts";
import type { Spanned } from "@r_masseater/fu4-expression-tree/model";
import { Array as Arr, Option, pipe } from "effect";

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

/** @hime5 fu4-zizmor-audits.rules.contains-arguments */
const PAIR = 2;

/** @hime5 fu4-zizmor-audits.rules.contains-searched */
const SEARCHED = 1;

const containsCheck = (args: readonly Spanned[]): Found =>
  pipe(
    Arr.get(args, SEARCHED),
    Option.filter(
      (second) =>
        args.length === PAIR &&
        second.expr.type === "context" &&
        Option.exists(Arr.head(args), isStringLiteral),
    ),
    Option.map((second) => second.origin.raw),
    Option.toArray,
  );

const walk = (spanned: Spanned): Found => {
  const { expr } = spanned;
  if (expr.type === "call" && expr.func === "contains") {
    const found = containsCheck(expr.args);
    if (Arr.isReadonlyArrayNonEmpty(found)) {
      return found;
    }
  }
  return pipe(childrenOf(expr), Arr.flatMap(walk));
};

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

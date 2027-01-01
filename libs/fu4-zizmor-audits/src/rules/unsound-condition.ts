import type { If } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { extractFenced } from "#/expressions/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  fixedBy,
  hidden,
  primary,
  severity,
  stripLastLineBreak,
  withKeys,
} from "#/findings/index.ts";
import type { FindingDraft, SymbolicLocation } from "#/findings/index.ts";
import { actionConditions, jobConditions, jobLocation } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.unsound-condition-meta */
const meta = { ident: "unsound-condition", desc: "unsound conditional expression" } as const;

/** @hime5 fu4-zizmor-audits.rules.unsound-condition-start */
const START = 0;

const isUnsound = (condition: If): boolean =>
  condition.type === "expr" &&
  Option.exists(
    extractFenced(condition.raw)(START),
    (found) => condition.raw.length > found.expr.raw.length,
  );

const endsAfterLineBreaks = (condition: If): boolean =>
  condition.type === "expr" && !isUnsound({ ...condition, raw: Str.trimEnd(condition.raw) });

const withFix =
  (condition: If, location: SymbolicLocation) =>
  (draft: FindingDraft): FindingDraft => {
    if (!endsAfterLineBreaks(condition)) {
      return draft;
    }
    return fixedBy(stripLastLineBreak(withKeys("if")(location).route))(draft);
  };

const process = (conditions: readonly (readonly [If, SymbolicLocation])[]): Drafts =>
  pipe(
    conditions,
    Arr.filter(([condition]) => isUnsound(condition)),
    Arr.map(([condition, location]) =>
      pipe(
        finding(meta),
        severity(SEVERITY.high),
        confidence(SEVERITY.high),
        at(hidden(location)),
        atPath(location, withKeys("if"), primary, annotated("condition always evaluates to true")),
        withFix(condition, location),
      ),
    ),
  );

/** @hime5 fu4-zizmor-audits.rules.unsound-condition-audit */
export const unsoundCondition: Audit = {
  ...meta,
  normalJob: (job) => process(jobConditions(job)),
  reusableJob: (job) =>
    job.model.if.pipe(
      Option.toArray,
      Arr.map((condition) => [condition, jobLocation(job)] as const),
      process,
    ),
  action: (action) => process(actionConditions(action)),
};

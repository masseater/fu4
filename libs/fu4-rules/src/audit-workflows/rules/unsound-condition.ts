import { Array as Arr, Option, String as Str, pipe } from "effect";

import { actionConditions } from "#/audit-workflows/action.ts";
import type { Audit, Drafts } from "#/audit-workflows/audit.ts";
import type { If } from "#/audit-workflows/common-model.ts";
import { extractFenced } from "#/audit-workflows/expressions.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { FindingDraft, SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import {
  at,
  atPath,
  confidence,
  finding,
  fixedBy,
  severity,
  stripLastLineBreak,
} from "#/audit-workflows/finding.ts";
import { annotated, hidden, primary, withKeys } from "#/audit-workflows/location.ts";
import { jobConditions } from "#/audit-workflows/workflow-steps.ts";
import { jobLocation } from "#/audit-workflows/workflow.ts";

/** @hime5 fu4-rules.unsound-condition.meta */
const meta = { ident: "unsound-condition", desc: "unsound conditional expression" } as const;

/** @hime5 fu4-rules.unsound-condition.start */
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

/** @hime5 fu4-rules.unsound-condition.audit */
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

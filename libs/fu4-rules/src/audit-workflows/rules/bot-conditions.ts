import { Array as Arr, Boolean as Bool, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/audit-workflows/audit.ts";
import type { If } from "#/audit-workflows/common-model.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { SymbolicLocation, Confidence } from "#/audit-workflows/finding-model.ts";
import { at, atPath, confidence, finding, severity } from "#/audit-workflows/finding.ts";
import { annotated, primary, withinText, withKeys } from "#/audit-workflows/location.ts";
import { conditionsOf, stepLocation, stepView } from "#/audit-workflows/workflow-steps.ts";
import { jobLocation, jobLocationWithGrip } from "#/audit-workflows/workflow.ts";

import { withAuthor } from "./bot-conditions-authors.ts";
import { spoofsIn } from "./bot-conditions-walk.ts";
import type { Spoof } from "./bot-conditions-walk.ts";

/** @hime5 fu4-rules.bot-conditions.meta */
const meta = { ident: "bot-conditions", desc: "spoofable bot actor check" } as const;

type Draft = Drafts[number];

type Workflow = Parameters<typeof withAuthor>[0];

/** @hime5 fu4-rules.bot-conditions.condition */
type Condition = readonly [If, SymbolicLocation, SymbolicLocation];

const confidenceOf = (dominating: boolean): Exclude<Confidence, "low"> =>
  Bool.match(dominating, { onTrue: () => "high", onFalse: () => "medium" });

const spoofedAt =
  (ifLocation: SymbolicLocation) =>
  (raw: string): ((draft: Draft) => Draft) =>
    atPath(ifLocation, primary, withinText(raw), annotated("actor context may be spoofable"));

const draftOf =
  (workflow: Workflow, parent: SymbolicLocation, ifLocation: SymbolicLocation) =>
  (spoof: Spoof): Draft =>
    pipe(
      finding(meta),
      severity(SEVERITY.high),
      confidence(confidenceOf(spoof.dominating)),
      at(parent),
      spoofedAt(ifLocation)(spoof.raw),
      withAuthor(workflow, ifLocation, spoof),
    );

const conditionDrafts =
  (workflow: Workflow) =>
  ([condition, parent, ifLocation]: Condition): Drafts => {
    if (condition.type !== "expr") {
      return [];
    }
    return Arr.map(spoofsIn(condition.raw), draftOf(workflow, parent, ifLocation));
  };

const process =
  (workflow: Workflow) =>
  (conditions: readonly Condition[]): Drafts =>
    pipe(conditions, Arr.flatMap(conditionDrafts(workflow)));

/** @hime5 fu4-rules.bot-conditions.audit */
export const botConditions: Audit = {
  ...meta,
  normalJob: (job) =>
    process(job.workflow)(
      conditionsOf(
        job,
        (condition) =>
          [condition, jobLocationWithGrip(job), withKeys("if")(jobLocation(job))] as const,
        (condition, step) =>
          [condition, stepView(step).locationWithGrip, withKeys("if")(stepLocation(step))] as const,
      ),
    ),
  reusableJob: (job) =>
    job.model.if.pipe(
      Option.toArray,
      Arr.map(
        (condition) =>
          [condition, jobLocationWithGrip(job), withKeys("if")(jobLocation(job))] as const,
      ),
      process(job.workflow),
    ),
};

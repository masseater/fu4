import type { If } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import { Array as Arr, Boolean as Bool, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
  withinText,
} from "#/findings/index.ts";
import type { Confidence, SymbolicLocation } from "#/findings/index.ts";
import {
  conditionsOf,
  jobLocation,
  jobLocationWithGrip,
  stepLocation,
  stepView,
} from "#/views/index.ts";

import { withAuthor } from "./authors.ts";
import { spoofsIn } from "./walk.ts";
import type { Spoof } from "./walk.ts";

/** @hime5 fu4-zizmor-audits.bot-conditions.meta */
const meta = { ident: "bot-conditions", desc: "spoofable bot actor check" } as const;

type Draft = Drafts[number];

type Workflow = Parameters<typeof withAuthor>[0];

/** @hime5 fu4-zizmor-audits.bot-conditions.condition */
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

/** @hime5 fu4-zizmor-audits.bot-conditions.audit */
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

import type { If } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { annotated, finding, withKeys, withinText } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import { conditionsOf, jobLocation, stepLocation } from "#/views/index.ts";

import { withAuthor } from "./authors.ts";
import { spoofsIn } from "./walk.ts";
import type { Spoof } from "./walk.ts";

/** @hime5 fu4-zizmor-audits.bot-conditions.meta */
const meta = { ident: "bot-conditions", desc: "spoofable bot actor check" } as const;

type Draft = Drafts[number];

type Workflow = Parameters<typeof withAuthor>[0];

/** @hime5 fu4-zizmor-audits.bot-conditions.condition */
type Condition = readonly [If, SymbolicLocation];

const draftOf =
  (workflow: Workflow, ifLocation: SymbolicLocation) =>
  (spoof: Spoof): Draft =>
    pipe(
      ifLocation,
      withinText(spoof.raw),
      annotated("actor context may be spoofable"),
      finding(meta),
      withAuthor(workflow, ifLocation, spoof),
    );

const conditionDrafts =
  (workflow: Workflow) =>
  ([condition, ifLocation]: Condition): Drafts => {
    if (condition.type !== "expr") {
      return [];
    }
    return Arr.map(spoofsIn(condition.raw), draftOf(workflow, ifLocation));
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
        (condition) => [condition, withKeys("if")(jobLocation(job))] as const,
        (condition, step) => [condition, withKeys("if")(stepLocation(step))] as const,
      ),
    ),
  reusableJob: (job) =>
    job.model.if.pipe(
      Option.toArray,
      Arr.map((condition) => [condition, withKeys("if")(jobLocation(job))] as const),
      process(job.workflow),
    ),
};

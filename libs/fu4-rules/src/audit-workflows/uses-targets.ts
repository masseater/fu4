import { Array as Arr, Option, pipe } from "effect";

import type { AuditContext, Produced, RepoView } from "#/audit-workflows/audit.ts";
import type { SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import type { AuditInput, ReusableJob } from "#/audit-workflows/input-model.ts";
import type { StepView } from "#/audit-workflows/step.ts";

import { annotated, primary, withinText, withKeys } from "./location.ts";
import { repoLocation, repoLocationWithGrip } from "./pre-commit.ts";
import { targetRef, targetText, usesRef } from "./uses.ts";
import type { RepoRef } from "./uses.ts";
import { jobLocation, jobLocationWithGrip } from "./workflow.ts";

/** @hime5 fu4-rules.uses-targets.target-kind */
export type TargetKind = "step" | "reusable" | "repo";

/** @hime5 fu4-rules.uses-targets.uses-target */
export interface UsesTarget {
  readonly kind: TargetKind;
  readonly input: AuditInput;
  readonly ref: RepoRef;
  readonly raw: string;
  readonly repo: string;
  readonly location: SymbolicLocation;
  readonly grip: SymbolicLocation;
  readonly at: (annotation: string) => SymbolicLocation;
}

type Uses = ReusableJob["model"]["uses"];

export type Check<Context> = (target: UsesTarget, context: Context) => Produced;

/** @hime5 fu4-rules.uses-targets.written */
interface Written {
  readonly key: string;
  readonly text: string;
  readonly raw: string;
  readonly repo: string;
}

/** @hime5 fu4-rules.uses-targets.place */
interface Place {
  readonly kind: TargetKind;
  readonly input: AuditInput;
  readonly location: SymbolicLocation;
  readonly grip: SymbolicLocation;
}

const targetOf =
  ({ kind, input, location, grip }: Place) =>
  ({ key, text, raw, repo }: Written, ref: RepoRef): UsesTarget => {
    const within = withinText(text);
    return {
      kind,
      input,
      ref,
      raw,
      repo,
      location,
      grip,
      at: (annotation) => pipe(location, withKeys(key), within, annotated(annotation), primary),
    };
  };

export const targetName = ({ kind, raw, repo }: UsesTarget): string => {
  if (kind === "repo") {
    return Arr.join([repo, raw], "@");
  }
  return raw;
};

const usesTarget = (uses: Uses, place: Place): Option.Option<UsesTarget> => {
  if (uses.type !== "repository") {
    return Option.none();
  }
  const written = { key: "uses", text: uses.slug, raw: uses.raw, repo: uses.slug };
  return Option.some(targetOf(place)(written, usesRef(uses)));
};

const checked =
  <Context extends AuditContext>(check: Check<Context>, context: Context) =>
  (target: Option.Option<UsesTarget>): Produced =>
    Option.match(target, {
      onNone: (): Produced => [],
      onSome: (found) => check(found, context),
    });

export const stepTargetCheck =
  <Context extends AuditContext>(check: Check<Context>) =>
  (view: StepView, context: Context): Produced => {
    if (view.body.type !== "uses") {
      return [];
    }
    const place: Place = {
      kind: "step",
      input: view.input,
      location: view.location,
      grip: view.locationWithGrip,
    };
    return checked(check, context)(usesTarget(view.body.uses, place));
  };

export const reusableTargetCheck =
  <Context extends AuditContext>(check: Check<Context>) =>
  (job: ReusableJob, context: Context): Produced => {
    const place: Place = {
      kind: "reusable",
      input: job.workflow,
      location: jobLocation(job),
      grip: jobLocationWithGrip(job),
    };
    return checked(check, context)(usesTarget(job.model.uses, place));
  };

export const repoTargetCheck =
  <Context extends AuditContext>(check: Check<Context>) =>
  (repo: RepoView, context: Context): Produced => {
    const { model } = repo;
    if (model.type !== "remote") {
      return [];
    }
    const place: Place = {
      kind: "repo",
      input: repo.input,
      location: repoLocation(repo),
      grip: repoLocationWithGrip(repo),
    };
    const written = {
      key: "repo",
      text: targetText(model.target),
      raw: model.rev,
      repo: model.repo,
    };
    return check(targetOf(place)(written, targetRef(model.target)(model.rev)), context);
  };

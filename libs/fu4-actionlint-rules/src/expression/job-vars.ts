import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import { strict } from "@r_masseater/fu4-expression-checker/types";
import type { Job } from "@r_masseater/fu4-workflow-model/model";
import { Option, pipe } from "effect";

import type { ExprEnv } from "./env.ts";
import { matrixType } from "./matrix-type.ts";
import { needsType } from "./outputs.ts";
import type { JobInfo } from "./outputs.ts";

export type JobVars = Pick<ContextTypes, "matrix" | "needs" | "steps">;

export const jobVars =
  (env: ExprEnv) =>
  (job: Job, infos: Readonly<Record<string, JobInfo>>): JobVars => {
    const needs = Option.some(needsType(env)(job, infos));
    const withNeeds: ExprEnv = { ...env, types: () => ({ ...env.types(), needs }) };
    const matrix = pipe(
      Option.fromNullishOr(job.strategy),
      Option.flatMap((strategy) => Option.fromNullishOr(strategy.matrix)),
      Option.map(matrixType(withNeeds)),
    );
    return { needs, matrix, steps: Option.some(strict()) };
  };

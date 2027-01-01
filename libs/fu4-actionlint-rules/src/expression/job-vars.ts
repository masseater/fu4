import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import { strict } from "@r_masseater/fu4-expression-checker/types";
import type { ObjectType } from "@r_masseater/fu4-expression-checker/types";
import type { Job } from "@r_masseater/fu4-workflow-model/model";
import { matrixOf } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, flow, Option, pipe } from "effect";

import { allOf, mapChecked } from "./checked.ts";
import type { Checked } from "./checked.ts";
import type { ExprEnv } from "./env.ts";
import { matrixType } from "./matrix-type.ts";
import { needsType } from "./outputs.ts";
import type { JobInfo } from "./outputs.ts";

export type JobVars = Pick<ContextTypes, "matrix" | "needs" | "steps">;

export const jobVars =
  (env: ExprEnv) =>
  (job: Job, infos: Readonly<Record<string, JobInfo>>): Checked<JobVars> => {
    const needs = Option.some(needsType(env)(job, infos));
    const withNeeds: ExprEnv = { ...env, types: () => ({ ...env.types(), needs }) };
    const varsOf = (matrix: Option.Option<ObjectType>): JobVars => ({
      needs,
      matrix,
      steps: Option.some(strict()),
    });
    return pipe(
      Option.toArray(matrixOf(job)),
      Arr.map(matrixType(withNeeds)),
      allOf,
      mapChecked(flow(Arr.head, varsOf)),
    );
  };

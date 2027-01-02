import type { ContextTypes } from "@r_masseater/fu4-expression-checker/checker";
import { strict } from "@r_masseater/fu4-expression-checker/value-types";
import type { ObjectType } from "@r_masseater/fu4-expression-checker/value-types";
import { matrixOf } from "@r_masseater/fu4-workflow-model/visiting";
import type { Job } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, flow, Option, pipe } from "effect";

import { allOf, mapChecked } from "./expression-text/index.ts";
import type { Checked, ExprEnv } from "./expression-text/index.ts";
import { matrixType } from "./matrix/index.ts";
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

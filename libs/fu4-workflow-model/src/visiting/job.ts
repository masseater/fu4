import { Option, pipe } from "effect";

import type { Job, Matrix } from "#/workflow-tree/index.ts";

export const matrixOf = (job: Job): Option.Option<Matrix> =>
  pipe(
    Option.fromNullishOr(job.strategy),
    Option.flatMap((strategy) => Option.fromNullishOr(strategy.matrix)),
  );

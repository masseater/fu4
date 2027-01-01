import type {
  Environment,
  Job,
  Services,
  Snapshot,
  Strategy,
} from "@r_masseater/fu4-workflow-model/model";
import { given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, pipe, Record as Rec } from "effect";

import { checkCall } from "./call.ts";
import { checkIf } from "./condition.ts";
import type { ExprEnv } from "./env.ts";
import { checkBool, checkNumber, checkObjectExpr } from "./one-expression.ts";
import { checkRunner } from "./runs-on.ts";
import { checkConcurrency, checkContainer, checkDefaults, checkEnv } from "./sections.ts";
import { checkString, checkStrings } from "./strings.ts";

const checkStrategy =
  (env: ExprEnv): Check<Strategy> =>
  (strategy) => [
    ...checkBool(env)(strategy.failFast, "jobs.<job_id>.strategy"),
    ...checkNumber(env)(strategy.maxParallel, "integer value", "jobs.<job_id>.strategy"),
  ];

const checkServices =
  (env: ExprEnv): Check<Services> =>
  (services) => [
    ...checkObjectExpr(env)(services.expression, "services", "jobs.<job_id>.services").findings,
    ...pipe(
      Rec.values(services.value),
      Arr.flatMap(({ container }) =>
        checkContainer(env)(
          container,
          "jobs.<job_id>.services",
          "jobs.<job_id>.services.<service_id>",
        ),
      ),
    ),
  ];

const checkRuntime = (env: ExprEnv, job: Job): readonly Finding[] => [
  ...checkBool(env)(job.continueOnError, "jobs.<job_id>.continue-on-error"),
  ...checkNumber(env)(job.timeoutMinutes, "float number value", "jobs.<job_id>.timeout-minutes"),
  ...checkContainer(env)(job.container, "jobs.<job_id>.container", "jobs.<job_id>.container"),
  ...given(checkServices(env))(job.services),
  ...given(checkStrategy(env))(job.strategy),
];

const checkSections = (env: ExprEnv, job: Job): readonly Finding[] => [
  ...checkConcurrency(env)(job.concurrency, "jobs.<job_id>.concurrency"),
  ...checkEnv(env)(job.env, "jobs.<job_id>.env"),
  ...checkDefaults(env)(job.defaults, "jobs.<job_id>.defaults.run"),
  ...checkIf(env)(job.condition, "jobs.<job_id>.if"),
];

const checkSnapshot =
  (env: ExprEnv): Check<Snapshot> =>
  ({ condition }) =>
    checkIf(env)(condition, "jobs.<job_id>.snapshot.if");

export const checkJobPre =
  (env: ExprEnv): Check<Job> =>
  (job) => [
    ...checkString(env)(job.name, "jobs.<job_id>.name"),
    ...checkStrings(env)(job.needs, ""),
    ...given(checkRunner(env))(job.runsOn),
    ...checkSections(env, job),
    ...checkRuntime(env, job),
    ...checkCall(env)(job.workflowCall),
    ...given(checkSnapshot(env))(job.snapshot),
  ];

const checkEnvironment =
  (env: ExprEnv): Check<Environment> =>
  (environment) => [
    ...checkString(env)(environment.name, "jobs.<job_id>.environment"),
    ...checkString(env)(environment.url, "jobs.<job_id>.environment.url"),
    ...checkBool(env)(environment.deployment, "jobs.<job_id>.environment"),
  ];

export const checkJobPost =
  (env: ExprEnv): Check<Job> =>
  (job) => [
    ...given(checkEnvironment(env))(job.environment),
    ...checkStrings(env)(Rec.values(job.outputs), "jobs.<job_id>.outputs.<output_id>"),
  ];

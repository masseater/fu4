import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/audit-workflows/audit.ts";
import type { EnvValue, LoE } from "#/audit-workflows/common-model.ts";
import { csharpBool } from "#/audit-workflows/env.ts";
import { PERSONA, SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import { atPath, confidence, finding, persona, severity } from "#/audit-workflows/finding.ts";
import { annotated, primary, withKeys } from "#/audit-workflows/location.ts";
import { stepLocation, stepsOf } from "#/audit-workflows/workflow-steps.ts";
import { jobLocation, normalJobsOf, workflowLocation } from "#/audit-workflows/workflow.ts";

/** @hime5 fu4-rules.insecure-commands.meta */
const meta = {
  ident: "insecure-commands",
  desc: "execution of insecure workflow commands is enabled",
} as const;

const check = (env: LoE<ReadonlyMap<string, EnvValue>>, location: SymbolicLocation): Drafts => {
  if (env.type === "expr") {
    return [
      pipe(
        finding(meta),
        confidence(SEVERITY.low),
        severity(SEVERITY.high),
        persona(PERSONA.auditor),
        atPath(
          location,
          primary,
          withKeys("env"),
          annotated("non-static environment may contain ACTIONS_ALLOW_UNSECURE_COMMANDS"),
        ),
      ),
    ];
  }
  if (
    !Option.exists(
      Option.fromNullishOr(env.value.get("ACTIONS_ALLOW_UNSECURE_COMMANDS")),
      csharpBool,
    )
  ) {
    return [];
  }
  return [
    pipe(
      finding(meta),
      confidence(SEVERITY.high),
      severity(SEVERITY.high),
      atPath(location, primary, withKeys("env"), annotated("insecure commands enabled here")),
    ),
  ];
};

/** @hime5 fu4-rules.insecure-commands.audit */
export const insecureCommands: Audit = {
  ...meta,
  workflow: (workflow) => [
    ...check(workflow.model.env, workflowLocation(workflow)),
    ...Arr.flatMap(normalJobsOf(workflow), (job) => [
      ...check(job.model.env, jobLocation(job)),
      ...pipe(
        stepsOf(job),
        Arr.filter((step) => step.model.body.type === "run"),
        Arr.flatMap((step) => check(step.model.env, stepLocation(step))),
      ),
    ]),
  ],
  compositeStep: (step) => {
    if (step.body.type === "run") {
      return check(step.env, step.location);
    }
    return [];
  },
};

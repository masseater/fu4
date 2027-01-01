import type { EnvValue } from "@r_masseater/fu4-zizmor-documents/env";
import type { LoE } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit, Drafts } from "#/auditing/index.ts";
import { csharpBool } from "#/expressions/index.ts";
import {
  PERSONA,
  SEVERITY,
  annotated,
  atPath,
  confidence,
  finding,
  persona,
  primary,
  severity,
  withKeys,
} from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";
import {
  jobLocation,
  normalJobsOf,
  stepLocation,
  stepsOf,
  workflowLocation,
} from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.insecure-commands-meta */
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

/** @hime5 fu4-zizmor-audits.rules.insecure-commands-audit */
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

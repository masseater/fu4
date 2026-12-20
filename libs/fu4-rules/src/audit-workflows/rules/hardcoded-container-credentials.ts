import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/audit-workflows/audit.ts";
import { literalItems } from "#/audit-workflows/common.ts";
import { extracted } from "#/audit-workflows/expressions.ts";
import { SEVERITY } from "#/audit-workflows/finding-model.ts";
import type { FindingDraft, SymbolicLocation } from "#/audit-workflows/finding-model.ts";
import { at, confidence, finding, severity } from "#/audit-workflows/finding.ts";
import { annotated, primary, withKeys } from "#/audit-workflows/location.ts";
import type { Container } from "#/audit-workflows/workflow-model.ts";
import { jobLocation, normalJobsOf } from "#/audit-workflows/workflow.ts";

/** @hime5 fu4-rules.hardcoded-container-credentials.meta */
const meta = {
  ident: "hardcoded-container-credentials",
  desc: "hardcoded credential in GitHub Actions container configurations",
} as const;

const hardcoded = (container: Container): boolean =>
  container.type === "container" &&
  pipe(
    container.credentials,
    Option.flatMap((credentials) => credentials.password),
    Option.exists((password) => !extracted(password).fenced),
  );

const draft = (location: SymbolicLocation): FindingDraft =>
  pipe(finding(meta), severity(SEVERITY.high), confidence(SEVERITY.high), at(location));

/** @hime5 fu4-rules.hardcoded-container-credentials.audit */
export const hardcodedContainerCredentials: Audit = {
  ...meta,
  workflow: (workflow) =>
    Arr.flatMap(normalJobsOf(workflow), (job) => {
      const base = primary(jobLocation(job));
      const own = pipe(
        Option.toArray(job.model.container),
        Arr.filter(hardcoded),
        Arr.map(() =>
          draft(
            annotated("container registry password is hard-coded")(
              withKeys("container", "credentials")(base),
            ),
          ),
        ),
      );
      const services = pipe(
        literalItems(job.model.services),
        Arr.filter(([, container]) => hardcoded(container)),
        Arr.map(([service]) =>
          draft(
            annotated(`service ${service}: container registry password is hard-coded`)(
              withKeys("services", service, "credentials")(base),
            ),
          ),
        ),
      );
      return [...own, ...services];
    }),
};

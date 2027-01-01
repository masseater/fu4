import { literalItems } from "@r_masseater/fu4-zizmor-documents/common";
import type { Container } from "@r_masseater/fu4-zizmor-documents/workflow";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { extracted } from "#/expressions/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
} from "#/findings/index.ts";
import type { FindingDraft, SymbolicLocation } from "#/findings/index.ts";
import { jobLocation, normalJobsOf } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.hardcoded-container-credentials-meta */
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

/** @hime5 fu4-zizmor-audits.rules.hardcoded-container-credentials-audit */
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

import type { NormalJob } from "@r_masseater/fu4-zizmor-documents/input";
import { literalItems } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import type { Container } from "@r_masseater/fu4-zizmor-documents/workflow";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { extracted } from "#/expressions/index.ts";
import {
  SEVERITY,
  annotated,
  atPath,
  confidence,
  finding,
  hidden,
  keyOnly,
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

/** @hime5 fu4-zizmor-audits.rules.defined */
interface Defined {
  readonly container: Container;
  readonly within: readonly string[];
  readonly keys: readonly string[];
  readonly annotation: string;
}

const containersOf = (job: NormalJob): readonly Defined[] => [
  ...pipe(
    Option.toArray(job.model.container),
    Arr.map((container) => ({
      container,
      within: ["container"],
      keys: ["container"],
      annotation: "this container definition",
    })),
  ),
  ...pipe(
    literalItems(job.model.services),
    Arr.map(([service, container]) => ({
      container,
      within: ["services"],
      keys: ["services", service],
      annotation: "this service definition",
    })),
  ),
];

const draftAt =
  (location: SymbolicLocation) =>
  ({ within, keys, annotation }: Defined): FindingDraft =>
    pipe(
      finding(meta),
      severity(SEVERITY.high),
      confidence(SEVERITY.high),
      atPath(location, withKeys(...within), hidden),
      atPath(location, withKeys(...keys), annotated(annotation), keyOnly),
      atPath(
        location,
        primary,
        withKeys(...keys, "credentials", "password"),
        annotated("uses a hard-coded credential here"),
      ),
    );

/** @hime5 fu4-zizmor-audits.rules.hardcoded-container-credentials-audit */
export const hardcodedContainerCredentials: Audit = {
  ...meta,
  workflow: (workflow) =>
    Arr.flatMap(normalJobsOf(workflow), (job) => {
      const draft = draftAt(jobLocation(job));
      return pipe(
        containersOf(job),
        Arr.filter(({ container }) => hardcoded(container)),
        Arr.map(draft),
      );
    }),
};

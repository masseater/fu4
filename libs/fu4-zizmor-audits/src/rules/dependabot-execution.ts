import { ACCESS } from "@r_masseater/fu4-zizmor-documents/dependabot";
import { Array as Arr, Option, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  primary,
  severity,
  withKeys,
} from "#/findings/index.ts";
import { updateLocation, updateLocationWithGrip, updatesOf } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.dependabot-execution-meta */
const meta = {
  ident: "dependabot-execution",
  desc: "external code execution in Dependabot updates",
} as const;

/** @hime5 fu4-zizmor-audits.rules.dependabot-execution-audit */
export const dependabotExecution: Audit = {
  ...meta,
  dependabot: (dependabot) =>
    pipe(
      updatesOf(dependabot),
      Arr.filter((update) =>
        Option.exists(
          Arr.get(dependabot.model.updates, update.index),
          (model) => model.insecureExternalCodeExecution === ACCESS.allow,
        ),
      ),
      Arr.map((update) =>
        pipe(
          finding(meta),
          confidence(SEVERITY.high),
          severity(SEVERITY.high),
          atPath(
            updateLocation(update),
            withKeys("insecure-external-code-execution"),
            primary,
            annotated("enabled here"),
          ),
          at(updateLocationWithGrip(update)),
        ),
      ),
    ),
};

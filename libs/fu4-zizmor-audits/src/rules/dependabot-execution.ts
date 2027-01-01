import { ACCESS } from "@r_masseater/fu4-zizmor-documents/dependabot";
import { Array as Arr, pipe } from "effect";

import type { Audit } from "#/auditing/index.ts";
import { annotated, finding, withKeys } from "#/findings/index.ts";
import { updateLocation, updatesOf } from "#/views/index.ts";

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
      Arr.filter((update) => update.model.insecureExternalCodeExecution === ACCESS.allow),
      Arr.map((update) =>
        finding(meta)(
          pipe(
            updateLocation(update),
            withKeys("insecure-external-code-execution"),
            annotated("enabled here"),
          ),
        ),
      ),
    ),
};

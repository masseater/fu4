import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import type { AuditInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Effect, Result, pipe } from "effect";

import { build } from "#/findings/index.ts";
import type { Finding } from "#/findings/index.ts";

import { runAudit } from "./dispatch.ts";
import type { AnyAudit, OutsideContext } from "./model.ts";
import { pending } from "./produced.ts";

/** @hime5 fu4-zizmor-audits.auditing.audit-run */
export interface AuditRun extends OutsideContext {
  readonly input: AuditInput;
}

export const findingsOf =
  (audit: AnyAudit) =>
  ({ input, ...context }: AuditRun): GitHubEffect<readonly Finding[]> =>
    Effect.map(pending(runAudit(audit)(input)(context)), (drafts) =>
      pipe(
        drafts,
        Arr.map(build(input.document)),
        Result.all,
        Result.getOrElse((): readonly Finding[] => []),
      ),
    );

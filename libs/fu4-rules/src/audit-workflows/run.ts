import { Array as Arr, Effect, Result, pipe } from "effect";

import type { AnyAudit, OutsideContext } from "#/audit-workflows/audit.ts";
import type { Finding } from "#/audit-workflows/finding-model.ts";
import type { AuditInput } from "#/audit-workflows/input-model.ts";
import type { GitHubEffect } from "#/github/index.ts";

import { runAudit } from "./dispatch.ts";
import { build } from "./finding.ts";
import { pending } from "./produced.ts";

/** @hime5 fu4-rules.run.audit-run */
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

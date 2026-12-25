import { Array as Arr, Effect, Option, Result, pipe } from "effect";

import type { AnyAudit, OutsideContext } from "#/audit-workflows/audit.ts";
import { PERSONAS, SEVERITIES } from "#/audit-workflows/finding-model.ts";
import type { Finding } from "#/audit-workflows/finding-model.ts";
import type { AuditInput } from "#/audit-workflows/input-model.ts";

import { configIgnores, disables, severityRemap } from "./config.ts";
import { runAudit } from "./dispatch.ts";
import { build } from "./finding.ts";
import { pending } from "./produced.ts";
import { CONFIDENCES } from "./settings.ts";
import type { ZizmorSettings } from "./settings.ts";

const below = <Value>(
  order: readonly Value[],
  minimum: Option.Option<Value>,
  value: Value,
): boolean => Option.exists(minimum, (each) => order.indexOf(each) > order.indexOf(value));

const remapped = (settings: ZizmorSettings, found: Finding): Finding => ({
  ...found,
  severity: Option.getOrElse(severityRemap(settings.config)(found), () => found.severity),
});

const visible =
  (settings: ZizmorSettings, input: AuditInput) =>
  (found: Finding): boolean =>
    !(
      PERSONAS.indexOf(settings.persona) > PERSONAS.indexOf(found.persona) ||
      found.ignored ||
      configIgnores(settings.config)(input.filename)(found) ||
      below(SEVERITIES, settings.minSeverity, found.severity) ||
      below(CONFIDENCES, settings.minConfidence, found.confidence)
    );

/** @hime5 fu4-rules.run.audit-run */
export interface AuditRun extends Omit<OutsideContext, "config"> {
  readonly input: AuditInput;
  readonly settings: ZizmorSettings;
}

export const findingsOf =
  (audit: AnyAudit) =>
  ({ input, settings, ...context }: AuditRun): Effect.Effect<readonly Finding[]> => {
    if (disables(settings.config)(audit.ident)) {
      return Effect.succeed([]);
    }
    const drafts = runAudit(audit)(input)({ config: settings.config, ...context });
    return Effect.map(pending(drafts), (all) =>
      pipe(
        all,
        Arr.map(build(input.document)),
        Result.all,
        Result.getOrElse((): readonly Finding[] => []),
        Arr.map((found) => remapped(settings, found)),
        Arr.filter(visible(settings, input)),
      ),
    );
  };

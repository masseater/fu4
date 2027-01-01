import { Array as Arr, pipe } from "effect";

import type { AuditContext, Drafts } from "#/auditing/index.ts";
import {
  annotated,
  at,
  atPath,
  finding,
  hidden,
  primary,
  withKeys,
  withinAt,
} from "#/findings/index.ts";
import type { AuditMeta } from "#/findings/index.ts";
import { stepCommands } from "#/scripts/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.reported-commands */
interface ReportedCommands {
  readonly commands: Parameters<typeof stepCommands>[0];
  readonly annotation: string;
}

export const commandDrafts =
  (meta: AuditMeta) =>
  ({ commands, annotation }: ReportedCommands) =>
  (step: StepView, context: AuditContext): Drafts =>
    pipe(
      stepCommands(commands)(context.parseScript)(step),
      Arr.map((command) =>
        pipe(
          finding(meta),
          at(hidden(step.location)),
          at(step.locationWithGrip),
          atPath(
            step.location,
            primary,
            withKeys("run"),
            withinAt(command.start)(command.text),
            annotated(annotation),
          ),
        ),
      ),
    );

import { Option, pipe } from "effect";

import type { OutsideAudit } from "#/audit-workflows/audit.ts";
import type { Project } from "#/fu4.ts";
import { valueAt } from "#/yaml/index.ts";

/** @hime5 fu4-rules.lock.lockfile-path */
const LOCKFILE = ".github/workflows/actions.lock";

export const isLocked =
  (project: Project) =>
  (path: string): boolean =>
    pipe(
      project.parse(LOCKFILE),
      Option.flatMap((source) => Option.fromNullishOr(source.yaml)),
      Option.flatMap(valueAt("workflows")),
      Option.flatMap(valueAt(path)),
      Option.isSome,
    );

export type StepAudit = NonNullable<OutsideAudit["step"]>;

export const unlessLocked =
  (step: StepAudit): StepAudit =>
  (view, context) => {
    if (isLocked(context.project)(view.input.path)) {
      return [];
    }
    return step(view, context);
  };

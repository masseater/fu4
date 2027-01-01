import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import { valueAt } from "@r_masseater/fu4-rule-kit/yaml";
import { Option, pipe } from "effect";

import type { OutsideAudit } from "#/auditing/index.ts";

/** @hime5 fu4-zizmor-audits.online.lockfile-path */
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

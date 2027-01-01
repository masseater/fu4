import { SHELL } from "@r_masseater/fu4-rule-kit/commands";
import type { Defaults, ExecRun, Job } from "@r_masseater/fu4-workflow-model/model";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { defaultShell, isWindows } from "#/shells/index.ts";

/** @hime5 fu4-actionlint-rules.step-rules.checked-shells */
const CHECKED = new Set<string>([SHELL.bash, SHELL.sh]);

const isChecked = (shell: string): boolean =>
  CHECKED.has(shell) || Str.startsWith("bash ")(shell) || Str.startsWith("sh ")(shell);

export const defaultShellName = (defaults: Defaults | undefined): Option.Option<string> =>
  Option.map(defaultShell(defaults), (shell) => shell.value);

const runnerShell = (job: Job): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(job.runsOn),
    Option.filter((runner) =>
      pipe(
        runner.labels,
        Arr.some((label) => isWindows(label.value)),
      ),
    ),
    Option.map((): string => SHELL.pwsh),
  );

export const jobShell = (job: Job, workflowShell: Option.Option<string>): Option.Option<string> =>
  pipe(
    defaultShellName(job.defaults),
    Option.orElse(() => workflowShell),
    Option.orElse(() => runnerShell(job)),
  );

export const runsInCheckedShell =
  (inherited: Option.Option<string>) =>
  (run: ExecRun): boolean =>
    pipe(
      Option.fromNullishOr(run.shell),
      Option.map((found) => found.value),
      Option.orElse(() => inherited),
      Option.getOrElse((): string => SHELL.bash),
      isChecked,
    );

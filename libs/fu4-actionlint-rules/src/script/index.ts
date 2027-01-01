import { SHELL } from "@r_masseater/fu4-rule-kit/commands";
import {
  expressionSpans,
  replaceExpressions,
} from "@r_masseater/fu4-workflow-model/expression-text";
import type { Defaults, ExecRun, Job } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Array as Arr, Option, String as Str, pipe } from "effect";

/** @hime5 fu4-actionlint-rules.script.checked-shells */
const CHECKED = new Set<string>([SHELL.bash, SHELL.sh]);

/** @hime5 fu4-actionlint-rules.script.encoder */
const encoder = new TextEncoder();

const masked = (found: string): string => Str.repeat(encoder.encode(found).length)("_");

export const sanitize: (script: string) => string = replaceExpressions(masked);

export const unsanitized =
  (script: string) =>
  (offset: number): number =>
    Arr.reduce(expressionSpans(script), offset, (at, { start, end }) => {
      if (start >= at) {
        return at;
      }
      const expression = Str.slice(start, end)(script);
      return at - masked(expression).length + expression.length;
    });

export const isChecked = (shell: string): boolean =>
  CHECKED.has(shell) || Str.startsWith("bash ")(shell) || Str.startsWith("sh ")(shell);

export const defaultShell = (defaults: Defaults | undefined): Option.Option<Text> =>
  pipe(
    Option.fromNullishOr(defaults),
    Option.flatMap((found) => Option.fromNullishOr(found.run)),
    Option.flatMap((run) => Option.fromNullishOr(run.shell)),
  );

export const shellOf = (defaults: Defaults | undefined): Option.Option<string> =>
  Option.map(defaultShell(defaults), (shell) => shell.value);

const isWindows = (label: string): boolean => {
  const lower = Str.toLowerCase(label);
  return lower === "windows" || Str.startsWith("windows-")(lower);
};

export const runnerShell = (job: Job): Option.Option<string> => {
  const windows = pipe(
    Option.fromNullishOr(job.runsOn),
    Option.exists((runner) =>
      pipe(
        runner.labels,
        Arr.some((label) => isWindows(label.value)),
      ),
    ),
  );
  return pipe(
    Option.some<string>(SHELL.pwsh),
    Option.filter(() => windows),
  );
};

/** @hime5 fu4-actionlint-rules.script.shells */
export interface Shells {
  workflow: Option.Option<string>;
  job: Option.Option<string>;
  runner: Option.Option<string>;
}

export const stepShell =
  (shells: Readonly<Shells>) =>
  (run: ExecRun): string =>
    pipe(
      Option.fromNullishOr(run.shell),
      Option.map((found) => found.value),
      Option.orElse(() => shells.job),
      Option.orElse(() => shells.workflow),
      Option.orElse(() => shells.runner),
      Option.getOrElse((): string => SHELL.bash),
    );

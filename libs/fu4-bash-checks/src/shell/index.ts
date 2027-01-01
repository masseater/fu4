import { SCRIPT_LANGUAGE } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext, Source } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { findingsIn } from "#/checks/index.ts";
import { describeFinding } from "#/findings/index.ts";
import type { Finding } from "#/findings/index.ts";
import { unreadableIn } from "#/reading/index.ts";
import type { Unreadable } from "#/reading/index.ts";

/** @hime5 fu4-bash-checks.shell.literal-dollar */
const LITERAL_DOLLAR = "$\\";

/** @hime5 fu4-bash-checks.shell.masked-dollar */
const MASKED_DOLLAR = "_\\";

/** @hime5 fu4-bash-checks.shell.problem */
export interface ShellProblem {
  readonly start: number;
  readonly message: string;
}

const problemOf = (finding: Finding): ShellProblem => ({
  start: finding.start,
  message: describeFinding(finding),
});

const problemsIn = ({ syntax, text }: Source): Result.Result<readonly ShellProblem[], Unreadable> =>
  pipe(
    Option.fromNullishOr(syntax),
    Option.match({
      onNone: () => Result.succeed([]),
      onSome: (root) =>
        pipe(
          unreadableIn(text, root),
          Option.match({
            onNone: () => Result.succeed(pipe(findingsIn(text, root), Arr.map(problemOf))),
            onSome: Result.fail,
          }),
        ),
    }),
  );

export const shellcheck =
  (parseScript: RuleContext["parseScript"]) =>
  (script: string): Result.Result<readonly ShellProblem[], Unreadable> =>
    pipe(
      script,
      Str.replaceAll(LITERAL_DOLLAR, MASKED_DOLLAR),
      (parseable) => parseScript(SCRIPT_LANGUAGE.bash, parseable),
      problemsIn,
    );

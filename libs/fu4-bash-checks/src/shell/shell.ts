import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option, Result, String as Str, pipe } from "effect";

import { findingsIn } from "#/checks/index.ts";
import { describeFinding } from "#/findings/index.ts";
import { unreadableIn } from "#/reading/index.ts";
import type { Unreadable } from "#/reading/index.ts";

import { readScript } from "./braced.ts";
import type { Script } from "./braced.ts";

/** @hime5 fu4-bash-checks.shell.literal-dollar */
const LITERAL_DOLLAR = "$\\";

/** @hime5 fu4-bash-checks.shell.masked-dollar */
const MASKED_DOLLAR = "_\\";

/** @hime5 fu4-bash-checks.shell.problem */
interface ShellProblem {
  readonly start: number;
  readonly message: string;
}

const problemsIn =
  (source: string) =>
  ({ syntax, text, originOf }: Script): Result.Result<readonly ShellProblem[], Unreadable> => {
    const describe = describeFinding(source);
    const placed = <Found extends { readonly start: number }>(found: Found): Found => ({
      ...found,
      start: originOf(found.start),
    });
    return Option.match(Option.fromNullishOr(syntax), {
      onNone: () => Result.succeed([]),
      onSome: (root) =>
        Option.match(unreadableIn(text, root), {
          onNone: () =>
            Result.succeed(
              pipe(
                findingsIn(root),
                Arr.map(placed),
                Arr.map((finding) => ({ start: finding.start, message: describe(finding) })),
              ),
            ),
          onSome: (unreadable) => Result.fail(placed(unreadable)),
        }),
    });
  };

export const shellcheck =
  (parseScript: RuleContext["parseScript"]) =>
  (script: string): Result.Result<readonly ShellProblem[], Unreadable> =>
    pipe(
      script,
      Str.replaceAll(LITERAL_DOLLAR, MASKED_DOLLAR),
      readScript(parseScript),
      problemsIn(script),
    );

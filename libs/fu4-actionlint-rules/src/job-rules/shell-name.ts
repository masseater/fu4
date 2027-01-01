import shells from "@r_masseater/fu4-github-data/github/shells.json" with { type: "json" };
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Runner } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { noop, runOf, stepRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, Order, String as Str, pipe } from "effect";

import { defaultShell } from "#/script/index.ts";

/** @hime5 fu4-actionlint-rules.job-rules.platform */
export type Platform = "any" | "unix" | "windows";

/** @hime5 fu4-actionlint-rules.job-rules.upstream-shells */
const SHELLS: Readonly<Record<Exclude<Platform, "any">, readonly string[]>> = shells;

/** @hime5 fu4-actionlint-rules.job-rules.available-shells */
const AVAILABLE: Readonly<Record<Platform, readonly string[]>> = {
  unix: Arr.dedupe(Arr.sort(SHELLS.unix, Order.String)),
  windows: Arr.dedupe(Arr.sort(SHELLS.windows, Order.String)),
  any: Arr.dedupe(Arr.sort([...SHELLS.unix, ...SHELLS.windows], Order.String)),
};

/** @hime5 fu4-actionlint-rules.job-rules.platform-suffix */
const ON: Readonly<Record<Platform, string>> = {
  any: "",
  unix: " on macOS or Linux",
  windows: " on Windows",
};

/** @hime5 fu4-actionlint-rules.job-rules.unix-exact-labels */
const UNIX_EXACT = new Set(["macos", "linux"]);

/** @hime5 fu4-actionlint-rules.job-rules.unix-prefixes */
const UNIX_PREFIXES: readonly string[] = ["macos-", "ubuntu-"];

const isWindows = (lower: string): boolean =>
  lower === "windows" || Str.startsWith("windows-")(lower);

const isUnix = (lower: string): boolean =>
  UNIX_EXACT.has(lower) ||
  pipe(
    UNIX_PREFIXES,
    Arr.some((prefix) => Str.startsWith(prefix)(lower)),
  );

const kindOf = (label: Text): Option.Option<Platform> => {
  const lower = Str.toLowerCase(label.value);
  if (isWindows(lower)) {
    return Option.some("windows");
  }
  if (isUnix(lower)) {
    return Option.some("unix");
  }
  return Option.none();
};

export const platformOf = (runner: Runner): Platform => {
  let found: Platform = "any";
  const kinds = pipe(
    runner.labels,
    Arr.map((label) => kindOf(label)),
    Arr.getSomes,
  );
  for (const kind of kinds) {
    if (found !== "any" && found !== kind) {
      return "any";
    }
    found = kind;
  }
  return found;
};

const isAccepted = (value: string, names: readonly string[]): boolean =>
  Str.includes("{0}")(value) ||
  containsExpression(value) ||
  Arr.contains(names, Str.toLowerCase(value));

const check =
  (fail: Fail, platform: Platform) =>
  (shell: Text | undefined): void => {
    const invalid = pipe(
      Option.fromNullishOr(shell),
      Option.filter((found) => !isAccepted(found.value, AVAILABLE[platform])),
    );
    for (const found of Option.toArray(invalid)) {
      const name = Str.toLowerCase(found.value);
      const names = AVAILABLE[platform];
      const on = pipe(
        ON[platform],
        Option.liftPredicate(() => Arr.contains(AVAILABLE.any, name)),
        Option.getOrElse(() => ""),
      );
      fail(
        found,
        `shell name ${quote(found.value)} is invalid${on}. available names are ${sortedQuotes(names)}`,
      );
    }
  };

/** @hime5 fu4-actionlint-rules.job-rules.shell-name-rule */
export const shellName: Rule = stepRule({
  description: "Reports shell names that the runner does not provide",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-shell-names",
  visitor: (fail): Visitor => {
    let platform: Platform = "any";
    return {
      ...noop(),
      workflowPre: (workflow): void => {
        defaultShell(workflow.defaults).pipe(Option.getOrUndefined, check(fail, platform));
      },
      jobPre: (job): void => {
        for (const runner of Option.toArray(Option.fromNullishOr(job.runsOn))) {
          platform = platformOf(runner);
          defaultShell(job.defaults).pipe(Option.getOrUndefined, check(fail, platform));
        }
      },
      step: (step): void => {
        for (const run of Option.toArray(runOf(step))) {
          check(fail, platform)(run.shell);
        }
      },
      jobPost: (): void => {
        platform = "any";
      },
    };
  },
});

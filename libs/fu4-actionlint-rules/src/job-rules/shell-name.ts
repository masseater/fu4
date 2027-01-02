import shells from "@r_masseater/fu4-github-data/github/shells.json" with { type: "json" };
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findingRule, given, runOf, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Checks, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { Runner } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, Order, pipe, String as Str } from "effect";

import { defaultShell, isWindows } from "#/shells/index.ts";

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

const isUnix = (label: string): boolean => {
  const lower = Str.toLowerCase(label);
  return (
    UNIX_EXACT.has(lower) ||
    pipe(
      UNIX_PREFIXES,
      Arr.some((prefix) => Str.startsWith(prefix)(lower)),
    )
  );
};

const kindOf = (label: Text): Option.Option<Platform> => {
  if (isWindows(label.value)) {
    return Option.some("windows");
  }
  if (isUnix(label.value)) {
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

const placeNote = (platform: Platform, shell: string): string => {
  if (Arr.contains(AVAILABLE.any, Str.toLowerCase(shell))) {
    return ON[platform];
  }
  return "";
};

const check = (platform: Platform): Check<Text | undefined> =>
  given((shell) => {
    const names = AVAILABLE[platform];
    return when(!isAccepted(shell.value, names), () => ({
      at: shell,
      message: `shell name ${quote(shell.value)} is invalid${placeNote(platform, shell.value)}. available names are ${sortedQuotes(names)}`,
    }));
  });

const checkDefault = (
  platform: Platform,
  defaults: Parameters<typeof defaultShell>[0],
): readonly Finding[] => pipe(Option.toArray(defaultShell(defaults)), Arr.flatMap(check(platform)));

/** @hime5 fu4-actionlint-rules.job-rules.shell-name-rule */
export const shellName: Rule = findingRule({
  description: "Reports shell names that the runner does not provide",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-shell-names",
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  checks: (): Checks => {
    let platform: Platform = "any";
    return {
      workflowPre: ({ defaults }) => checkDefault(platform, defaults),
      jobPre: ({ runsOn, defaults }) =>
        given((runner: Runner) => {
          platform = platformOf(runner);
          return checkDefault(platform, defaults);
        })(runsOn),
      step: (step) =>
        pipe(
          Option.toArray(runOf(step)),
          Arr.flatMap(({ shell }) => check(platform)(shell)),
        ),
      jobPost: (): readonly Finding[] => {
        platform = "any";
        return [];
      },
    };
  },
});

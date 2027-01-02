import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findReusable } from "@r_masseater/fu4-workflow-model/reusable";
import type { ReusableMetadata } from "@r_masseater/fu4-workflow-model/reusable";
import { localPath, selfReferenceProblem } from "@r_masseater/fu4-workflow-model/uses";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { WorkflowCall } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Result, String as Str } from "effect";

import type { CalleeEnv } from "#/callees/index.ts";

import { checkReusableCall } from "./reusable-call.ts";

/** @hime5 fu4-actionlint-rules.trigger-rules.separators */
const SEPARATORS: readonly string[] = ["/", "/", "@"];

/** @hime5 fu4-actionlint-rules.trigger-rules.nothing-before */
const NOTHING_BEFORE = 0;

/** @hime5 fu4-actionlint-rules.trigger-rules.separator-width */
const SEPARATOR_WIDTH = 1;

const isLocalFormat = (uses: string): boolean =>
  Option.exists(
    localPath(uses),
    (rest) =>
      Str.isNonEmpty(rest) &&
      Option.match(Str.indexOf("@")(rest), {
        onNone: () => true,
        onSome: (index) => index === NOTHING_BEFORE,
      }),
  );

const isRepoFormat = (uses: string): boolean => {
  if (Str.startsWith(".")(uses)) {
    return false;
  }
  let rest = uses;
  for (const separator of SEPARATORS) {
    const index = Str.indexOf(separator)(rest);
    if (Option.isNone(index) || index.value === NOTHING_BEFORE) {
      return false;
    }
    rest = Str.slice(index.value + SEPARATOR_WIDTH)(rest);
  }
  return Str.isNonEmpty(rest);
};

const checkLocal = (
  { project, once }: CalleeEnv<ReusableMetadata>,
  call: WorkflowCall,
  uses: Text,
): readonly Finding[] => {
  const judge = Result.match({
    onFailure: (message: string): readonly Finding[] =>
      once(uses.value)(() => [{ at: uses, message }]),
    onSuccess: checkReusableCall(uses, call),
  });
  return pipe(findReusable(project)(uses.value), Option.toArray, Arr.flatMap(judge));
};

const malformed = (uses: Text): Finding => ({
  at: uses,
  message: `reusable workflow call ${quote(uses.value)} at "uses" is not following the format "owner/repo/path/to/workflow.yml@ref" nor "./path/to/workflow.yml". see https://docs.github.com/en/actions/learn-github-actions/reusing-workflows for more details`,
});

export const checkUses =
  (env: CalleeEnv<ReusableMetadata>, call: WorkflowCall): Check<Text> =>
  (uses) => {
    const selfReference = selfReferenceProblem(uses.value);
    if (Option.isSome(selfReference)) {
      return [{ at: uses, message: selfReference.value }];
    }
    if (isLocalFormat(uses.value)) {
      return checkLocal(env, call, uses);
    }
    if (isRepoFormat(uses.value)) {
      return pipe(
        Option.toArray(env.remote(uses.value)),
        Arr.flatMap(checkReusableCall(uses, call)),
      );
    }
    return [malformed(uses)];
  };

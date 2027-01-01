import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { WorkflowCall } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findReusable, skipReusable } from "@r_masseater/fu4-workflow-model/reusable";
import { localPath, selfReferenceProblem } from "@r_masseater/fu4-workflow-model/uses";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Result, String as Str } from "effect";
import type { Effect } from "effect";

import type { remoteWorkflows } from "#/callees/index.ts";

import { checkReusableCall } from "./reusable-call.ts";

/** @hime5 fu4-actionlint-rules.trigger-rules.separators */
const SEPARATORS: readonly string[] = ["/", "/", "@"];

/** @hime5 fu4-actionlint-rules.trigger-rules.none */
const NONE = 0;

/** @hime5 fu4-actionlint-rules.trigger-rules.next */
const NEXT = 1;

const isLocalFormat = (uses: string): boolean =>
  Option.exists(
    localPath(uses),
    (rest) =>
      Str.isNonEmpty(rest) &&
      Option.match(Str.indexOf("@")(rest), {
        onNone: () => true,
        onSome: (index) => index === NONE,
      }),
  );

const isRepoFormat = (uses: string): boolean => {
  if (Str.startsWith(".")(uses)) {
    return false;
  }
  let rest = uses;
  for (const separator of SEPARATORS) {
    const index = Str.indexOf(separator)(rest);
    if (Option.isNone(index) || index.value === NONE) {
      return false;
    }
    rest = Str.slice(index.value + NEXT)(rest);
  }
  return Str.isNonEmpty(rest);
};

/** @hime5 fu4-actionlint-rules.trigger-rules.call-env */
export interface CallEnv {
  readonly fail: Fail;
  readonly project: Project;
  readonly workflows: Effect.Success<ReturnType<typeof remoteWorkflows>>;
}

const checkLocal = ({ fail, project }: CallEnv, call: WorkflowCall, uses: Text): void => {
  for (const found of Option.toArray(findReusable(project)(uses.value))) {
    Result.match(found, {
      onFailure: (message) => {
        fail(uses, message);
      },
      onSuccess: (metadata) => {
        checkReusableCall({ fail, uses })(call, metadata);
      },
    });
  }
};

const failMalformed = ({ fail, project }: CallEnv, uses: Text): void => {
  if (Str.startsWith("./")(uses.value)) {
    skipReusable(project)(uses.value);
  }
  fail(
    uses,
    `reusable workflow call ${quote(uses.value)} at "uses" is not following the format "owner/repo/path/to/workflow.yml@ref" nor "./path/to/workflow.yml". see https://docs.github.com/en/actions/learn-github-actions/reusing-workflows for more details`,
  );
};

export const checkUses = (env: CallEnv, call: WorkflowCall, uses: Text): void => {
  const { fail } = env;
  const selfReference = selfReferenceProblem(uses.value);
  if (Option.isSome(selfReference)) {
    fail(uses, selfReference.value);
  } else if (isLocalFormat(uses.value)) {
    checkLocal(env, call, uses);
  } else if (isRepoFormat(uses.value)) {
    for (const metadata of Option.toArray(env.workflows(uses.value))) {
      checkReusableCall({ fail, uses })(call, metadata);
    }
  } else {
    failMalformed(env, uses);
  }
};

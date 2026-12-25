import { Option, Result, String as Str, pipe } from "effect";
import type { Effect } from "effect";

import { remoteWorkflows } from "#/check-workflows/callees.ts";
import { callingRule } from "#/check-workflows/calling-rule.ts";
import { checkReusableCall } from "#/check-workflows/reusable-call.ts";
import { noop } from "#/check-workflows/workflow-rule.ts";
import type { Fail } from "#/check-workflows/workflow-rule.ts";
import { INPUT_KIND } from "#/fu4.ts";
import type { Project, Rule } from "#/fu4.ts";
import { quote } from "#/text/index.ts";
import { isSelfReferenceWithRef, localPath, selfReferenceError } from "#/uses/index.ts";
import { containsExpression, findReusable, skipReusable } from "#/workflow/index.ts";
import type { WorkflowCall } from "#/workflow/index.ts";
import type { Text } from "#/yaml/index.ts";

/** @hime5 fu4-rules.check-workflow-call.separators */
const SEPARATORS: readonly string[] = ["/", "/", "@"];

/** @hime5 fu4-rules.check-workflow-call.none */
const NONE = 0;

/** @hime5 fu4-rules.check-workflow-call.next */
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

/** @hime5 fu4-rules.check-workflow-call.env */
interface Env {
  readonly fail: Fail;
  readonly project: Project;
  readonly workflows: Effect.Success<ReturnType<typeof remoteWorkflows>>;
}

const checkLocal = ({ fail, project }: Env, call: WorkflowCall, uses: Text): void => {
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

const failMalformed = ({ fail, project }: Env, uses: Text): void => {
  if (Str.startsWith("./")(uses.value)) {
    skipReusable(project)(uses.value);
  }
  fail(
    uses,
    `reusable workflow call ${quote(uses.value)} at "uses" is not following the format "owner/repo/path/to/workflow.yml@ref" nor "./path/to/workflow.yml". see https://docs.github.com/en/actions/learn-github-actions/reusing-workflows for more details`,
  );
};

const checkUses = (env: Env, call: WorkflowCall, uses: Text): void => {
  const { fail } = env;
  if (isSelfReferenceWithRef(uses.value)) {
    fail(uses, selfReferenceError(uses.value));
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

const usesOf = (call: WorkflowCall): Option.Option<Text> =>
  pipe(
    Option.fromNullishOr(call.uses),
    Option.filter((uses) => Str.isNonEmpty(uses.value) && !containsExpression(uses.value)),
  );

/** @hime5 fu4-rules.check-workflow-call.rule */
export const workflowCall: Rule = callingRule({
  kinds: [INPUT_KIND.workflow],
  description:
    "Reports reusable workflow calls with a malformed uses or inputs and secrets that the callee does not declare",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-workflow-call-syntax",
  reads: remoteWorkflows,
  visitor: (fail, { project }, workflows) => ({
    ...noop(),
    jobPre: (job): void => {
      for (const call of Option.toArray(Option.fromNullishOr(job.workflowCall))) {
        for (const uses of Option.toArray(usesOf(call))) {
          checkUses({ fail, project, workflows }, call, uses);
        }
      }
    },
  }),
});

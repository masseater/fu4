import scopes from "@r_masseater/fu4-github-data/github/permissions.json" with { type: "json" };
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote, quotes, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import type { Permissions } from "@r_masseater/fu4-workflow-model/model";
import { noop, workflowRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, Predicate, Record as Rec } from "effect";

/** @hime5 fu4-actionlint-rules.workflow-rules.scopes */
const SCOPES: Readonly<Record<string, readonly string[]>> = scopes;

/** @hime5 fu4-actionlint-rules.workflow-rules.all */
const ALL = new Set(["write-all", "read-all"]);

const checkScopes = (fail: Fail, permissions: Permissions): void => {
  for (const scope of Rec.values(permissions.scopes)) {
    const name = scope.name.value;
    const values = Rec.get(SCOPES, name);
    if (Option.isNone(values)) {
      fail(
        scope.name,
        `unknown permission scope ${quote(name)}. all available permission scopes are ${sortedQuotes(Rec.keys(SCOPES))}`,
      );
    } else if (!Arr.contains(values.value, scope.value.value)) {
      fail(
        scope.value,
        `${quote(scope.value.value)} is invalid as permission of scope ${quote(name)}. available values are ${quotes(values.value)}`,
      );
    }
  }
};

const check =
  (fail: Fail) =>
  (permissions: Permissions | undefined): void => {
    for (const found of Option.toArray(Option.fromNullishOr(permissions))) {
      if (Predicate.isUndefined(found.all)) {
        checkScopes(fail, found);
      } else if (!ALL.has(found.all.value)) {
        fail(
          found.all,
          `${quote(found.all.value)} is invalid for permission for all the scopes. available values are "read-all", "write-all" or {}`,
        );
      }
    }
  };

/** @hime5 fu4-actionlint-rules.workflow-rules.permissions-rule */
export const permissions: Rule = workflowRule({
  description: "Reports unknown permission scopes and invalid permission values",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#permissions",
  visitor: (fail): Visitor => ({
    ...noop(),
    workflowPre: (workflow): void => {
      check(fail)(workflow.permissions);
    },
    jobPre: (job): void => {
      check(fail)(job.permissions);
    },
  }),
});

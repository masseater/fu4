import scopes from "@r_masseater/fu4-github-data/github/permissions.json" with { type: "json" };
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote, quotes, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import type { NamedText, Permissions } from "@r_masseater/fu4-workflow-model/model";
import { findingRule, given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Predicate, Record as Rec } from "effect";

/** @hime5 fu4-actionlint-rules.workflow-rules.scopes */
const SCOPES: Readonly<Record<string, readonly string[]>> = scopes;

/** @hime5 fu4-actionlint-rules.workflow-rules.all */
const ALL = new Set(["write-all", "read-all"]);

const checkScope = ({ name, value }: NamedText): readonly Finding[] =>
  Option.match(Rec.get(SCOPES, name.value), {
    onNone: () => [
      {
        at: name,
        message: `unknown permission scope ${quote(name.value)}. all available permission scopes are ${sortedQuotes(Rec.keys(SCOPES))}`,
      },
    ],
    onSome: (values) =>
      when(!Arr.contains(values, value.value), () => ({
        at: value,
        message: `${quote(value.value)} is invalid as permission of scope ${quote(name.value)}. available values are ${quotes(values)}`,
      })),
  });

/** @hime5 fu4-actionlint-rules.workflow-rules.check-permissions */
const check = given(({ all, scopes: each }: Permissions) => {
  if (Predicate.isUndefined(all)) {
    return pipe(Rec.values(each), Arr.flatMap(checkScope));
  }
  return when(!ALL.has(all.value), () => ({
    at: all,
    message: `${quote(all.value)} is invalid for permission for all the scopes. available values are "read-all", "write-all" or {}`,
  }));
});

/** @hime5 fu4-actionlint-rules.workflow-rules.permissions-rule */
export const permissions: Rule = findingRule({
  description: "Reports unknown permission scopes and invalid permission values",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#permissions",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({
    workflowPre: (workflow) => check(workflow.permissions),
    jobPre: (job) => check(job.permissions),
  }),
});

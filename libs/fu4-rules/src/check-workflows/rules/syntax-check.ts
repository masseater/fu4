import { Array as Arr, Function as Fn, Record as Rec, Result } from "effect";

import { inputOf } from "#/audit-workflows/index.ts";
import { defineRule, INPUT_KIND } from "#/fu4.ts";
import type { Rule, RuleContext } from "#/fu4.ts";
import { optional } from "#/record/index.ts";
import { compositeOf, workflowOf } from "#/workflow/index.ts";
import { lengthAt } from "#/yamlpath/index.ts";

type Problem = Parameters<RuleContext["report"]>[0];

/** @hime5 fu4-rules.syntax-check.reasons-per-file */
const ONE_REASON = 1;

const brokenIn = ({ kind, source }: RuleContext): readonly Problem[] => {
  if (kind === INPUT_KIND.workflow) {
    return workflowOf(source).errors;
  }
  if (kind === INPUT_KIND.action && Arr.isReadonlyArrayEmpty(source.errors)) {
    return compositeOf(source).errors;
  }
  return Arr.take(source.errors, ONE_REASON);
};

const unreadIn = ({ kind, filename, source }: RuleContext): readonly Problem[] =>
  Result.match(inputOf(kind)(filename)(source), {
    onSuccess: () => [],
    onFailure: ({ at, message }) => [
      {
        line: at.line,
        column: at.column,
        message: `the zizmor audits cannot read this file: ${message}`,
        ...optional("length")(lengthAt(source)(at)),
      },
    ],
  });

/** @hime5 fu4-rules.syntax-check.rule */
export const syntaxCheck: Rule = defineRule({
  meta: {
    description:
      "Reports files that GitHub or pre-commit cannot load, or that the audits cannot read",
    docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-syntax",
    kinds: Rec.values(INPUT_KIND),
  },
  check: (context) => {
    const problems = Arr.match(brokenIn(context), {
      onEmpty: () => unreadIn(context),
      onNonEmpty: Fn.identity<readonly Problem[]>,
    });
    for (const problem of problems) {
      context.report(problem);
    }
  },
});

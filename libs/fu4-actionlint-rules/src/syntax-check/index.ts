import { defineRule } from "@r_masseater/fu4";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule, RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import { lengthAt } from "@r_masseater/fu4-rule-kit/yamlpath";
import { compositeOf, workflowOf } from "@r_masseater/fu4-workflow-model/documents";
import { inputOf } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Function as Fn, Record as Rec, Result } from "effect";

type Problem = Parameters<RuleContext["report"]>[0];

/** @hime5 fu4-actionlint-rules.syntax-check.reasons-per-file */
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

/** @hime5 fu4-actionlint-rules.syntax-check.rule */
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

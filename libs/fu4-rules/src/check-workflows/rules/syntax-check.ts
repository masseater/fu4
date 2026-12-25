import { defineRule } from "#/fu4.ts";
import type { Rule } from "#/fu4.ts";
import { workflowOf } from "#/workflow/index.ts";

/** @hime5 fu4-rules.syntax-check.rule */
export const syntaxCheck: Rule = defineRule({
  meta: {
    description: "Reports workflow files that GitHub Actions cannot load",
    docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-syntax",
    kinds: ["workflow"],
  },
  check: (context) => {
    for (const problem of workflowOf(context.source).errors) {
      context.report(problem);
    }
  },
});

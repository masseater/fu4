import { isConstant } from "@r_masseater/fu4-expression-checker/functions";
import { parse } from "@r_masseater/fu4-expression-checker/syntax";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { EXPRESSION_CLOSE, EXPRESSION_OPEN } from "@r_masseater/fu4-rule-kit/expression-fence";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Snapshot } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findingRule, given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, pipe, Result, String as Str } from "effect";

/** @hime5 fu4-actionlint-rules.workflow-rules.if-cond-start */
const START = 0;

/** @hime5 fu4-actionlint-rules.workflow-rules.single */
const SINGLE = 2;

const checkExpression = (at: Text, input: string): readonly Finding[] => {
  const trimmed = Str.trim(input);
  const constant = pipe(
    parse(`${trimmed}${EXPRESSION_CLOSE}`).result,
    Result.getSuccess,
    Option.exists(isConstant),
  );
  return when(constant, () => ({
    at,
    message: `constant expression ${quote(trimmed)} in condition. remove the if: section`,
  }));
};

const checkPlaceholder =
  (condition: Text): Check<readonly [number, number]> =>
  ([start, end]) => {
    const { value } = condition;
    const extra =
      start > START ||
      end + EXPRESSION_CLOSE.length < value.length ||
      Str.split(EXPRESSION_OPEN)(value).length > SINGLE;
    if (extra) {
      return [
        {
          at: condition,
          message: `if: condition ${quote(value)} is always evaluated to true because extra characters are around \${{ }}`,
        },
      ];
    }
    return checkExpression(condition, Str.slice(start + EXPRESSION_OPEN.length, end)(value));
  };

/** @hime5 fu4-actionlint-rules.workflow-rules.check-condition */
const checkCondition = given((condition: Text) =>
  pipe(
    Option.all([
      Str.indexOf(EXPRESSION_OPEN)(condition.value),
      Str.indexOf(EXPRESSION_CLOSE)(condition.value),
    ]),
    Option.match({
      onNone: () => checkExpression(condition, condition.value),
      onSome: checkPlaceholder(condition),
    }),
  ),
);

/** @hime5 fu4-actionlint-rules.workflow-rules.if-cond-rule */
export const ifCond: Rule = findingRule({
  description: "Reports if: conditions that are always true or constant",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#if-cond-constant",
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  checks: () => ({
    jobPre: (job) => [
      ...checkCondition(job.condition),
      ...given(({ condition }: Snapshot) => checkCondition(condition))(job.snapshot),
    ],
    step: ({ condition }) => checkCondition(condition),
  }),
});

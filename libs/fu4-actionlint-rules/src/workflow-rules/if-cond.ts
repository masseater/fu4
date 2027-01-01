import { isConstant } from "@r_masseater/fu4-expression-checker/functions";
import { parse } from "@r_masseater/fu4-expression-checker/syntax";
import type { Position, Rule } from "@r_masseater/fu4-rule-kit/engine";
import { EXPRESSION_CLOSE, EXPRESSION_OPEN } from "@r_masseater/fu4-rule-kit/expression-fence";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { noop, stepRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Result, String as Str, pipe } from "effect";

/** @hime5 fu4-actionlint-rules.workflow-rules.if-cond-start */
const START = 0;

/** @hime5 fu4-actionlint-rules.workflow-rules.single */
const SINGLE = 2;

const checkExpression =
  (fail: Fail) =>
  (at: Position, input: string): void => {
    const trimmed = Str.trim(input);
    const constant = pipe(
      parse(`${trimmed}${EXPRESSION_CLOSE}`).result,
      Result.getSuccess,
      Option.exists(isConstant),
    );
    if (constant) {
      fail(at, `constant expression ${quote(trimmed)} in condition. remove the if: section`);
    }
  };

const checkPlaceholder =
  (fail: Fail) =>
  (condition: Text, start: number, end: number): void => {
    const { value } = condition;
    const extra =
      start > START ||
      end + EXPRESSION_CLOSE.length < value.length ||
      Str.split(EXPRESSION_OPEN)(value).length > SINGLE;
    if (extra) {
      fail(
        condition,
        `if: condition ${quote(value)} is always evaluated to true because extra characters are around \${{ }}`,
      );
      return;
    }
    checkExpression(fail)(condition, Str.slice(start + EXPRESSION_OPEN.length, end)(value));
  };

const checkCondition =
  (fail: Fail) =>
  (condition: Text | undefined): void => {
    for (const found of Option.toArray(Option.fromNullishOr(condition))) {
      Option.match(
        Option.all([
          Str.indexOf(EXPRESSION_OPEN)(found.value),
          Str.indexOf(EXPRESSION_CLOSE)(found.value),
        ]),
        {
          onNone: () => {
            checkExpression(fail)(found, found.value);
          },
          onSome: ([start, end]) => {
            checkPlaceholder(fail)(found, start, end);
          },
        },
      );
    }
  };

/** @hime5 fu4-actionlint-rules.workflow-rules.if-cond-rule */
export const ifCond: Rule = stepRule({
  description: "Reports if: conditions that are always true or constant",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#if-cond-constant",
  visitor: (fail): Visitor => ({
    ...noop(),
    jobPre: (job): void => {
      checkCondition(fail)(job.condition);
      for (const snapshot of Option.toArray(Option.fromNullishOr(job.snapshot))) {
        checkCondition(fail)(snapshot.condition);
      }
    },
    step: (step): void => {
      checkCondition(fail)(step.condition);
    },
  }),
});

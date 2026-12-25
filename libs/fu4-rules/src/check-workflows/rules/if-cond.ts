import { Option, Result, String as Str, pipe } from "effect";

import { stepRule } from "#/check-workflows/step-rule.ts";
import { noop } from "#/check-workflows/workflow-rule.ts";
import type { Fail, Visitor } from "#/check-workflows/workflow-rule.ts";
import { isConstant, parse } from "#/expression/index.ts";
import type { Position, Rule } from "#/fu4.ts";
import { quote } from "#/text/index.ts";
import type { Text } from "#/yaml/index.ts";

/** @hime5 fu4-rules.check-if-cond.open */
const OPEN = "${{";

/** @hime5 fu4-rules.check-if-cond.close */
const CLOSE = "}}";

/** @hime5 fu4-rules.check-if-cond.start */
const START = 0;

/** @hime5 fu4-rules.check-if-cond.single */
const SINGLE = 2;

const checkExpression =
  (fail: Fail) =>
  (at: Position, input: string): void => {
    const trimmed = Str.trim(input);
    const constant = pipe(
      parse(`${trimmed}${CLOSE}`).result,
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
      start > START || end + CLOSE.length < value.length || Str.split(OPEN)(value).length > SINGLE;
    if (extra) {
      fail(
        condition,
        `if: condition ${quote(value)} is always evaluated to true because extra characters are around \${{ }}`,
      );
      return;
    }
    checkExpression(fail)(condition, Str.slice(start + OPEN.length, end)(value));
  };

const checkCondition =
  (fail: Fail) =>
  (condition: Text | undefined): void => {
    for (const found of Option.toArray(Option.fromNullishOr(condition))) {
      Option.match(Option.all([Str.indexOf(OPEN)(found.value), Str.indexOf(CLOSE)(found.value)]), {
        onNone: () => {
          checkExpression(fail)(found, found.value);
        },
        onSome: ([start, end]) => {
          checkPlaceholder(fail)(found, start, end);
        },
      });
    }
  };

/** @hime5 fu4-rules.check-if-cond.rule */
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

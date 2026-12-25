import { Option, String as Str } from "effect";

import { stepRule } from "#/check-workflows/step-rule.ts";
import type { StepVisitor } from "#/check-workflows/step-rule.ts";
import { noop } from "#/check-workflows/workflow-rule.ts";
import type { Fail } from "#/check-workflows/workflow-rule.ts";
import type { Position, Rule } from "#/fu4.ts";
import { quote } from "#/text/index.ts";
import { containsExpression } from "#/workflow/index.ts";
import { describePosition } from "#/yaml/index.ts";
import type { Text } from "#/yaml/index.ts";

/** @hime5 fu4-rules.check-id.pattern */
const ID = /^[A-Z_a-z][\w-]*$/u;

const validate =
  (fail: Fail) =>
  (id: Text, what: string): void => {
    if (Str.isEmpty(id.value) || containsExpression(id.value) || ID.test(id.value)) {
      return;
    }
    fail(
      id,
      `invalid ${what} ID ${quote(id.value)}. ${what} ID must start with a letter or _ and contain only alphanumeric characters, -, or _`,
    );
  };

/** @hime5 fu4-rules.check-id.rule */
export const id: Rule = stepRule({
  description:
    "Reports invalid job and step IDs and step IDs duplicated within a job or a composite action",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#id-naming-convention",
  visitor: (fail): StepVisitor => {
    const seen = new Map<string, Position>();
    let owner = "a job";
    return {
      ...noop(),
      compositePre: (): void => {
        owner = "a composite action";
      },
      jobPre: (job): void => {
        seen.clear();
        validate(fail)(job.id, "job");
        for (const need of job.needs) {
          validate(fail)(need, "job");
        }
      },
      step: (step): void => {
        for (const stepId of Option.toArray(Option.fromNullishOr(step.id))) {
          validate(fail)(stepId, "step");
          const key = Str.toLowerCase(stepId.value);
          const previous = Option.fromNullishOr(seen.get(key));
          if (Option.isNone(previous)) {
            seen.set(key, stepId);
          } else {
            fail(
              stepId,
              `step ID ${quote(stepId.value)} duplicates. previously defined at ${describePosition(previous.value)}. step ID must be unique within ${owner}. note that step ID is case insensitive`,
            );
          }
        }
      },
    };
  },
});

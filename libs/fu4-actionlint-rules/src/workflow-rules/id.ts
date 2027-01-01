import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { describePosition } from "@r_masseater/fu4-rule-kit/yaml";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { findingRule, given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Checks, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, String as Str } from "effect";

/** @hime5 fu4-actionlint-rules.workflow-rules.pattern */
const ID = /^[A-Z_a-z][\w-]*$/u;

const isId = (text: string): boolean =>
  Str.isEmpty(text) || containsExpression(text) || ID.test(text);

const validate =
  (what: string): Check<Text> =>
  (id) =>
    when(!isId(id.value), () => ({
      at: id,
      message: `invalid ${what} ID ${quote(id.value)}. ${what} ID must start with a letter or _ and contain only alphanumeric characters, -, or _`,
    }));

/** @hime5 fu4-actionlint-rules.workflow-rules.id-rule */
export const id: Rule = findingRule({
  description:
    "Reports invalid job and step IDs and step IDs duplicated within a job or a composite action",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#id-naming-convention",
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  checks: (): Checks => {
    const seen = new Map<string, Position>();
    let owner = "a job";
    const checkDuplicate = (stepId: Text): readonly Finding[] => {
      const key = Str.toLowerCase(stepId.value);
      return pipe(
        Option.fromNullishOr(seen.get(key)),
        Option.match({
          onNone: () => {
            seen.set(key, stepId);
            return [];
          },
          onSome: (previous) => [
            {
              at: stepId,
              message: `step ID ${quote(stepId.value)} duplicates. previously defined at ${describePosition(previous)}. step ID must be unique within ${owner}. note that step ID is case insensitive`,
            },
          ],
        }),
      );
    };
    return {
      compositePre: (): readonly Finding[] => {
        owner = "a composite action";
        return [];
      },
      jobPre: (job): readonly Finding[] => {
        seen.clear();
        return pipe([job.id, ...job.needs], Arr.flatMap(validate("job")));
      },
      step: ({ id: stepId }) =>
        given((found: Text) => [...validate("step")(found), ...checkDuplicate(found)])(stepId),
    };
  },
});

import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { isExpressionAssigned } from "@r_masseater/fu4-workflow-model/expression-text";
import { findingRule, given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import type { Container, Job, Service } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

const checkContainer =
  (place: string): Check<Container> =>
  ({ credentials: found }) =>
    pipe(
      Option.fromNullishOr(found),
      Option.flatMap(({ password }) => Option.fromNullishOr(password)),
      Option.filter(({ value }) => !isExpressionAssigned(value)),
      Option.toArray,
      Arr.map((password) => ({
        at: password,
        message: `"password" section in ${place} should be specified via secrets. do not put password value directly`,
      })),
    );

export const servicesOf = (job: Job): readonly Service[] =>
  pipe(
    Option.fromNullishOr(job.services),
    Option.match({ onNone: () => [], onSome: (services) => Rec.values(services.value) }),
  );

/** @hime5 fu4-actionlint-rules.job-rules.rule */
export const credentials: Rule = findingRule({
  description: "Reports container passwords written directly instead of through secrets",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-hardcoded-credentials",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({
    jobPre: (job) => [
      ...given(checkContainer('"container" section'))(job.container),
      ...pipe(
        servicesOf(job),
        Arr.flatMap(({ name, container }) =>
          checkContainer(`${quote(name.value)} service`)(container),
        ),
      ),
    ],
  }),
});

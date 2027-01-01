import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { isExpressionAssigned } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Container, Job, Service } from "@r_masseater/fu4-workflow-model/model";
import { noop, workflowRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Record as Rec, pipe } from "effect";

const checkContainer =
  (fail: Fail) =>
  (place: string, container: Container): void => {
    const password = pipe(
      Option.fromNullishOr(container.credentials),
      Option.flatMap((found) => Option.fromNullishOr(found.password)),
      Option.filter((found) => !isExpressionAssigned(found.value)),
    );
    for (const found of Option.toArray(password)) {
      fail(
        found,
        `"password" section in ${place} should be specified via secrets. do not put password value directly`,
      );
    }
  };

export const servicesOf = (job: Job): readonly Service[] =>
  pipe(
    Option.fromNullishOr(job.services),
    Option.match({ onNone: () => [], onSome: (services) => Rec.values(services.value) }),
  );

/** @hime5 fu4-actionlint-rules.job-rules.rule */
export const credentials: Rule = workflowRule({
  description: "Reports container passwords written directly instead of through secrets",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-hardcoded-credentials",
  visitor: (fail): Visitor => ({
    ...noop(),
    jobPre: (job): void => {
      for (const container of Option.toArray(Option.fromNullishOr(job.container))) {
        checkContainer(fail)('"container" section', container);
      }
      for (const service of servicesOf(job)) {
        checkContainer(fail)(`${quote(service.name.value)} service`, service.container);
      }
    },
  }),
});

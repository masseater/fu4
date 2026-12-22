import { Option, Record as Rec, pipe } from "effect";

import { noop, workflowRule } from "#/check-workflows/workflow-rule.ts";
import type { Fail, Visitor } from "#/check-workflows/workflow-rule.ts";
import type { Rule } from "#/fu4.ts";
import { quote } from "#/text/index.ts";
import { isExpressionAssigned } from "#/workflow/index.ts";
import type { Container, Job, Service } from "#/workflow/index.ts";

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

/** @hime5 fu4-rules.check-credentials.rule */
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

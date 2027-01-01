import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Container, Env } from "@r_masseater/fu4-workflow-model/model";
import { noop, stepRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Predicate, Record as Rec, pipe } from "effect";

import { servicesOf } from "#/job-rules/index.ts";

/** @hime5 fu4-actionlint-rules.workflow-rules.invalid */
const INVALID = /[\t &=]/u;

const checkEnv =
  (fail: Fail) =>
  (env: Env | undefined): void => {
    const literal = pipe(
      Option.fromNullishOr(env),
      Option.filter((found) => Predicate.isUndefined(found.expression)),
    );
    for (const found of Option.toArray(literal)) {
      for (const { name } of Rec.values(found.vars)) {
        if (!containsExpression(name.value) && INVALID.test(name.value)) {
          fail(
            name,
            `environment variable name ${quote(name.value)} is invalid. '&', '=' and spaces should not be contained`,
          );
        }
      }
    }
  };

const checkContainer =
  (fail: Fail) =>
  (container: Container | undefined): void => {
    for (const found of Option.toArray(Option.fromNullishOr(container))) {
      checkEnv(fail)(found.env);
    }
  };

/** @hime5 fu4-actionlint-rules.workflow-rules.env-var-rule */
export const envVar: Rule = stepRule({
  description: "Reports environment variable names containing '&', '=' or spaces",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-env-var-names",
  visitor: (fail): Visitor => ({
    ...noop(),
    workflowPre: (workflow): void => {
      checkEnv(fail)(workflow.env);
    },
    jobPre: (job): void => {
      checkEnv(fail)(job.env);
      checkContainer(fail)(job.container);
      for (const service of servicesOf(job)) {
        checkContainer(fail)(service.container);
      }
    },
    step: (step): void => {
      checkEnv(fail)(step.env);
    },
  }),
});

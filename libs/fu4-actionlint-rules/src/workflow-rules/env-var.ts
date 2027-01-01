import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Container, Env } from "@r_masseater/fu4-workflow-model/model";
import { findingRule, given } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, pipe, Predicate, Record as Rec } from "effect";

import { servicesOf } from "#/job-rules/index.ts";

/** @hime5 fu4-actionlint-rules.workflow-rules.invalid */
const INVALID = /[\t &=]/u;

/** @hime5 fu4-actionlint-rules.workflow-rules.check-env */
const checkEnv = given((env: Env) => {
  if (Predicate.isNotUndefined(env.expression)) {
    return [];
  }
  return pipe(
    Rec.values(env.vars),
    Arr.filter(({ name }) => !containsExpression(name.value) && INVALID.test(name.value)),
    Arr.map(({ name }) => ({
      at: name,
      message: `environment variable name ${quote(name.value)} is invalid. '&', '=' and spaces should not be contained`,
    })),
  );
});

/** @hime5 fu4-actionlint-rules.workflow-rules.check-container */
const checkContainer = given(({ env }: Container) => checkEnv(env));

/** @hime5 fu4-actionlint-rules.workflow-rules.env-var-rule */
export const envVar: Rule = findingRule({
  description: "Reports environment variable names containing '&', '=' or spaces",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-env-var-names",
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  checks: () => ({
    workflowPre: ({ env }) => checkEnv(env),
    jobPre: (job) => [
      ...checkEnv(job.env),
      ...checkContainer(job.container),
      ...pipe(
        servicesOf(job),
        Arr.flatMap(({ container }) => checkContainer(container)),
      ),
    ],
    step: ({ env }) => checkEnv(env),
  }),
});

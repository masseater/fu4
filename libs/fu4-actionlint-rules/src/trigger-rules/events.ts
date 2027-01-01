import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import type { Event } from "@r_masseater/fu4-workflow-model/model";
import { eachEvent, findingRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import { Match } from "effect";

import { checkCallDefaults } from "./call-defaults.ts";
import { checkDispatch } from "./dispatch.ts";
import { checkSchedule } from "./schedule.ts";
import { checkWebhook } from "./webhook.ts";

/** @hime5 fu4-actionlint-rules.trigger-rules.check-event */
const checkEvent: Check<Event> = Match.type<Event>().pipe(
  Match.discriminatorsExhaustive("type")({
    schedule: checkSchedule,
    workflow_dispatch: checkDispatch,
    workflow_call: checkCallDefaults,
    webhook: checkWebhook,
    repository_dispatch: () => [],
    image_version: () => [],
  }),
);

/** @hime5 fu4-actionlint-rules.trigger-rules.rule */
export const events: Rule = findingRule({
  description: "Reports invalid triggers, filters, schedules and inputs in the on section",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-unknown-webhook-event-and-activity-types",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({ workflowPre: eachEvent(checkEvent) }),
});

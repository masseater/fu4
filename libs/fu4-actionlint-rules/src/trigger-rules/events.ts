import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import type { Event } from "@r_masseater/fu4-workflow-model/model";
import { eachEvent, noop, workflowRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Function as Fn, Match } from "effect";

import { checkCallDefaults } from "./call-defaults.ts";
import { checkDispatch } from "./dispatch.ts";
import { checkSchedule } from "./schedule.ts";
import { checkWebhook } from "./webhook.ts";

const checkEvent = (fail: Fail): ((event: Event) => void) =>
  Match.type<Event>().pipe(
    Match.discriminatorsExhaustive("type")({
      schedule: checkSchedule(fail),
      workflow_dispatch: checkDispatch(fail),
      workflow_call: checkCallDefaults(fail),
      webhook: checkWebhook(fail),
      repository_dispatch: Fn.constVoid,
      image_version: Fn.constVoid,
    }),
  );

/** @hime5 fu4-actionlint-rules.trigger-rules.rule */
export const events: Rule = workflowRule({
  description: "Reports invalid triggers, filters, schedules and inputs in the on section",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-unknown-webhook-event-and-activity-types",
  visitor: (fail): Visitor => ({
    ...noop(),
    workflowPre: eachEvent(checkEvent(fail)),
  }),
});

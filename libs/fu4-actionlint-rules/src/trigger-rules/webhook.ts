import webhooks from "@r_masseater/fu4-github-data/github/webhooks.json" with { type: "json" };
import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import type { WebhookEvent } from "@r_masseater/fu4-workflow-model/model";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { checkExclusive } from "./filters.ts";

/** @hime5 fu4-actionlint-rules.trigger-rules.activity-types */
const WEBHOOKS: Readonly<Record<string, readonly string[] | string>> = webhooks;

/** @hime5 fu4-actionlint-rules.trigger-rules.unknown-docs */
const UNKNOWN_DOCS =
  "https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#webhook-events";

const checkTypes =
  (fail: Fail, event: WebhookEvent) =>
  (expected: readonly string[]): void => {
    const hook = quote(event.hook.value);
    if (Arr.isReadonlyArrayEmpty(expected) && Arr.isReadonlyArrayNonEmpty(event.types)) {
      fail(event.hook, `"types" cannot be specified for ${hook} Webhook event`);
      return;
    }
    const invalid = pipe(
      event.types,
      Arr.filter((kind) => !Arr.contains(expected, kind.value)),
    );
    for (const kind of invalid) {
      fail(
        kind,
        `invalid activity type ${quote(kind.value)} for ${hook} Webhook event. available types are ${sortedQuotes(expected)}`,
      );
    }
  };

const checkWorkflows = (fail: Fail, event: WebhookEvent): void => {
  const hook = event.hook.value;
  const configured = Arr.isReadonlyArrayNonEmpty(event.workflows);
  if (hook === EVENT.workflow_run && !configured) {
    fail(event, 'no workflow is configured for "workflow_run" event');
  }
  if (hook !== EVENT.workflow_run && configured) {
    fail(
      event,
      `"workflows" cannot be configured for ${quote(hook)} event. it is only for workflow_run event`,
    );
  }
};

const checkFilters = (fail: Fail, event: WebhookEvent): void => {
  const check = checkExclusive({ fail, hook: event.hook.value });
  check({
    filter: event.paths,
    ignore: event.pathsIgnore,
    available: [EVENT.push, EVENT.pull_request, EVENT.pull_request_target],
  });
  check({
    filter: event.branches,
    ignore: event.branchesIgnore,
    available: [
      EVENT.merge_group,
      EVENT.push,
      EVENT.pull_request,
      EVENT.pull_request_target,
      EVENT.workflow_run,
    ],
  });
  check({ filter: event.tags, ignore: event.tagsIgnore, available: [EVENT.push] });
};

export const checkWebhook =
  (fail: Fail) =>
  (event: WebhookEvent): void => {
    Option.match(Rec.get(WEBHOOKS, event.hook.value), {
      onNone: () => {
        fail(
          event,
          `unknown Webhook event ${quote(event.hook.value)}. see ${UNKNOWN_DOCS} for list of all Webhook event names`,
        );
      },
      onSome: (types) => {
        if (typeof types !== "string") {
          checkTypes(fail, event)(types);
        }
        checkWorkflows(fail, event);
        checkFilters(fail, event);
      },
    });
  };

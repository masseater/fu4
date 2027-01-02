import webhooks from "@r_masseater/fu4-github-data/github/webhooks.json" with { type: "json" };
import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import { when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { WebhookEvent } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import { checkExclusive } from "./filters.ts";

/** @hime5 fu4-actionlint-rules.trigger-rules.activity-types */
const WEBHOOKS: Readonly<Record<string, readonly string[] | string>> = webhooks;

/** @hime5 fu4-actionlint-rules.trigger-rules.unknown-docs */
const UNKNOWN_DOCS =
  "https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#webhook-events";

const checkTypes =
  ({ hook: at, types }: WebhookEvent): Check<readonly string[]> =>
  (expected) => {
    const hook = quote(at.value);
    if (Arr.isReadonlyArrayEmpty(expected)) {
      return when(Arr.isReadonlyArrayNonEmpty(types), () => ({
        at,
        message: `"types" cannot be specified for ${hook} Webhook event`,
      }));
    }
    return pipe(
      types,
      Arr.filter((kind) => !Arr.contains(expected, kind.value)),
      Arr.map((kind) => ({
        at: kind,
        message: `invalid activity type ${quote(kind.value)} for ${hook} Webhook event. available types are ${sortedQuotes(expected)}`,
      })),
    );
  };

const checkWorkflows = (event: WebhookEvent): readonly Finding[] => {
  const hook = event.hook.value;
  const configured = Arr.isReadonlyArrayNonEmpty(event.workflows);
  if (hook === EVENT.workflow_run) {
    return when(!configured, () => ({
      at: event,
      message: 'no workflow is configured for "workflow_run" event',
    }));
  }
  return when(configured, () => ({
    at: event,
    message: `"workflows" cannot be configured for ${quote(hook)} event. it is only for workflow_run event`,
  }));
};

const checkFilters = (event: WebhookEvent): readonly Finding[] =>
  pipe(
    [
      {
        filter: event.paths,
        ignore: event.pathsIgnore,
        available: [EVENT.push, EVENT.pull_request, EVENT.pull_request_target],
      },
      {
        filter: event.branches,
        ignore: event.branchesIgnore,
        available: [
          EVENT.merge_group,
          EVENT.push,
          EVENT.pull_request,
          EVENT.pull_request_target,
          EVENT.workflow_run,
        ],
      },
      { filter: event.tags, ignore: event.tagsIgnore, available: [EVENT.push] },
    ],
    Arr.flatMap(checkExclusive(event.hook.value)),
  );

const checkActivity = (
  event: WebhookEvent,
  types: readonly string[] | string,
): readonly Finding[] => {
  if (typeof types === "string") {
    return [];
  }
  return checkTypes(event)(types);
};

export const checkWebhook: Check<WebhookEvent> = (event) =>
  Option.match(Rec.get(WEBHOOKS, event.hook.value), {
    onNone: () => [
      {
        at: event,
        message: `unknown Webhook event ${quote(event.hook.value)}. see ${UNKNOWN_DOCS} for list of all Webhook event names`,
      },
    ],
    onSome: (types) => [
      ...checkActivity(event, types),
      ...checkWorkflows(event),
      ...checkFilters(event),
    ],
  });

import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type {
  Event,
  EventFilter,
  WebhookEvent,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe } from "effect";

import { andThen, checkStrings, sound } from "#/expression/expression-text/index.ts";
import type { Checked, ExprEnv, Maybe } from "#/expression/expression-text/index.ts";

import { checkCallEvent } from "./call-event.ts";
import { checkDispatchEvent } from "./dispatch-event.ts";
import { withEventVars } from "./event-vars.ts";
import type { EventVars } from "./event-vars.ts";

/** @hime5 fu4-actionlint-rules.expression.no-vars */
const NO_VARS: EventVars = {
  inputs: Option.none(),
  dispatchInputs: Option.none(),
  secrets: Option.none(),
};

const valuesOf = (filter: Maybe<EventFilter>): readonly Text[] =>
  pipe(
    Option.fromNullishOr(filter),
    Option.map((found) => found.values),
    Option.getOrElse((): readonly Text[] => []),
  );

const webhookTexts = (event: WebhookEvent): readonly Maybe<Text>[] => [
  ...event.types,
  ...pipe(
    [
      event.branches,
      event.branchesIgnore,
      event.tags,
      event.tagsIgnore,
      event.paths,
      event.pathsIgnore,
    ],
    Arr.flatMap(valuesOf),
  ),
  ...event.workflows,
];

const textsOf = (event: Event): readonly Maybe<Text>[] => {
  if (event.type === "webhook") {
    return webhookTexts(event);
  }
  if (event.type === "schedule") {
    return pipe(
      event.schedules,
      Arr.flatMap((schedule) => [schedule.cron, schedule.timezone]),
    );
  }
  if (event.type === "repository_dispatch") {
    return event.types;
  }
  if (event.type === "image_version") {
    return [...event.names, ...event.versions];
  }
  return [];
};

const checkTyped = (env: ExprEnv, event: Event, current: EventVars): Checked<EventVars> => {
  if (event.type === "workflow_dispatch") {
    return checkDispatchEvent(env, event, current);
  }
  if (event.type === "workflow_call") {
    return checkCallEvent(env, event, current);
  }
  return sound(current);
};

const checkEvent =
  (env: ExprEnv, event: Event) =>
  (current: EventVars): Checked<EventVars> => {
    const scoped = withEventVars(env)(current);
    const { value, findings } = checkTyped(scoped, event, current);
    return { value, findings: [...checkStrings(scoped)(textsOf(event), ""), ...findings] };
  };

export const checkEvents =
  (env: ExprEnv) =>
  (events: readonly Event[]): Checked<EventVars> =>
    Arr.reduce(events, sound(NO_VARS), (checked, event) =>
      andThen(checkEvent(env, event))(checked),
    );

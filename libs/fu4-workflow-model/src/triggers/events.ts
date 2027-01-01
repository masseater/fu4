import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { SCHEDULE_KEY } from "@r_masseater/fu4-rule-kit/keys";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import type { Text } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Option, pipe } from "effect";

import {
  checkSequence,
  emptyableSection,
  foldEntries,
  parseMapping,
  parseString,
  parseStringOrSequence,
  rejecting,
  setters,
} from "#/decoding/index.ts";
import type { Entry, Handler, Handlers, Sink } from "#/decoding/index.ts";
import type {
  EventFilter,
  RepositoryDispatchEvent,
  ScheduleEntry,
  ScheduleEvent,
  WebhookEvent,
} from "#/model/index.ts";

/** @hime5 fu4-workflow-model.triggers.schedule-element */
const SCHEDULE_ELEMENT = 'element of "schedule" section';

/** @hime5 fu4-workflow-model.triggers.schedule-state */
interface ScheduleState {
  readonly cron?: Text;
  readonly timezone?: Text;
}

const nonEmpty =
  (sink: Sink) =>
  (entry: Entry): Option.Option<Text> =>
    Option.liftPredicate(parseString(sink)(entry.value, false), (text) => text.value !== "");

const scheduleEntry =
  (sink: Sink) =>
  (node: YamlNode): Option.Option<ScheduleEntry> => {
    const { setSome } = setters<ScheduleState>();
    const state = foldEntries<ScheduleState>({
      entries: parseMapping(sink)({
        place: SCHEDULE_ELEMENT,
        node,
        allowEmpty: false,
        caseSensitive: true,
      }),
      initial: {},
      handlers: [
        [SCHEDULE_KEY.cron, setSome("cron", nonEmpty(sink))],
        [SCHEDULE_KEY.timezone, setSome("timezone", nonEmpty(sink))],
      ],
      unknown: rejecting({ sink, section: SCHEDULE_ELEMENT, keys: "schedule" }),
    });
    return pipe(
      Option.fromNullishOr(state.cron),
      Option.map((cron): ScheduleEntry => ({
        cron,
        ...optional("timezone")(Option.fromNullishOr(state.timezone)),
      })),
    );
  };

export const parseSchedule =
  (sink: Sink) =>
  (node: YamlNode): Option.Option<ScheduleEvent> => {
    if (!checkSequence(sink)({ section: EVENT.schedule, node, allowEmpty: false })) {
      return Option.none();
    }
    return Option.some({
      type: "schedule",
      schedules: pipe(
        node.children,
        Arr.flatMap((child) => Option.toArray(scheduleEntry(sink)(child))),
      ),
    });
  };

const strings =
  (sink: Sink) =>
  (entry: Entry): readonly Text[] =>
    parseStringOrSequence(sink)({
      section: entry.key.value,
      node: entry.value,
      allowEmpty: false,
      allowElementEmpty: false,
    });

export const parseRepositoryDispatch =
  (sink: Sink) =>
  (node: YamlNode): RepositoryDispatchEvent =>
    foldEntries<RepositoryDispatchEvent>({
      entries: emptyableSection(sink)(EVENT.repository_dispatch, node),
      initial: { type: "repository_dispatch", types: [] },
      handlers: [["types", setters<RepositoryDispatchEvent>().set("types", strings(sink))]],
      unknown: rejecting({ sink, section: EVENT.repository_dispatch, keys: "repositoryDispatch" }),
    });

/** @hime5 fu4-workflow-model.triggers.webhook-filters */
const WEBHOOK_FILTERS = [
  ["branches", "branches"],
  ["branches-ignore", "branchesIgnore"],
  ["tags", "tags"],
  ["tags-ignore", "tagsIgnore"],
  ["paths", "paths"],
  ["paths-ignore", "pathsIgnore"],
] as const;

export const emptyWebhook = (name: Text): WebhookEvent => ({
  type: "webhook",
  hook: name,
  types: [],
  workflows: [],
  line: name.line,
  column: name.column,
});

const webhookHandlers = (sink: Sink): Handlers<WebhookEvent> => {
  const { set } = setters<WebhookEvent>();
  const filter = (entry: Entry): EventFilter => ({ name: entry.key, values: strings(sink)(entry) });
  return [
    ["types", set("types", strings(sink))],
    ["workflows", set("workflows", strings(sink))],
    ...pipe(
      WEBHOOK_FILTERS,
      Arr.map(([key, field]): readonly [string, Handler<WebhookEvent>] => [
        key,
        set(field, filter),
      ]),
    ),
  ];
};

export const parseWebhook =
  (sink: Sink) =>
  (name: Text, node: YamlNode): WebhookEvent =>
    foldEntries<WebhookEvent>({
      entries: emptyableSection(sink)(name.value, node),
      initial: emptyWebhook(name),
      handlers: webhookHandlers(sink),
      unknown: rejecting({ sink, section: name.value, keys: "webhook" }),
    });

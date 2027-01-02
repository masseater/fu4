import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { ScheduleEntry, ScheduleEvent } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Result, String as Str } from "effect";

import { intervalSeconds, parseCron } from "./cron/index.ts";
import type { Schedule } from "./cron/index.ts";

/** @hime5 fu4-actionlint-rules.trigger-rules.min-interval */
const MIN_INTERVAL = 300;

/** @hime5 fu4-actionlint-rules.trigger-rules.reserved-zones */
const RESERVED = new Set(["utc", "local"]);

const checkInterval =
  (spec: Text): Check<Schedule> =>
  (schedule) =>
    pipe(
      intervalSeconds(schedule),
      Option.filter((seconds) => seconds < MIN_INTERVAL),
      Option.toArray,
      Arr.map((seconds) => ({
        at: spec,
        message: `scheduled job runs too frequently. it runs once per ${String(seconds)} seconds. the shortest interval is once every 5 minutes`,
      })),
    );

const checkCron = (spec: Text): readonly Finding[] =>
  Result.match(parseCron(spec.value), {
    onFailure: (reason) => [
      {
        at: spec,
        message: `invalid CRON format ${quote(spec.value)} in schedule event: ${reason}`,
      },
    ],
    onSuccess: checkInterval(spec),
  });

/** @hime5 fu4-actionlint-rules.trigger-rules.unregistered-zones */
const UNREGISTERED = new Set([
  "ACT",
  "AET",
  "AGT",
  "ART",
  "AST",
  "BET",
  "BST",
  "CAT",
  "CNT",
  "CST",
  "CTT",
  "EAT",
  "ECT",
  "IET",
  "IST",
  "JST",
  "MIT",
  "NET",
  "NST",
  "PLT",
  "PNT",
  "PRT",
  "PST",
  "SST",
  "VST",
]);

/** @hime5 fu4-actionlint-rules.trigger-rules.zone-name */
const ZONE_NAME = /^[a-z]/iu;

const isRegistered = (name: string): boolean =>
  ZONE_NAME.test(name) && !UNREGISTERED.has(Str.toUpperCase(name));

const isKnownZone = (name: string): boolean =>
  Result.isSuccess(Result.try(() => new Intl.DateTimeFormat("en", { timeZone: name })));

const isValidZone = (name: string): boolean =>
  isRegistered(name) && !RESERVED.has(Str.toLowerCase(name)) && isKnownZone(name);

const checkTimezone = (timezone: Text): readonly Finding[] =>
  when(!isValidZone(timezone.value), () => ({
    at: timezone,
    message: `invalid timezone ${quote(timezone.value)} in schedule event. it must be a valid IANA timezone name`,
  }));

const checkEntry = ({ cron, timezone }: ScheduleEntry): readonly Finding[] => [
  ...checkCron(cron),
  ...given(checkTimezone)(timezone),
];

export const checkSchedule: Check<ScheduleEvent> = ({ schedules }) =>
  pipe(schedules, Arr.flatMap(checkEntry));

import { Array as Arr, DateTime, Option, pipe } from "effect";

import type { Field } from "./field.ts";
import type { Schedule } from "./schedule.ts";

/** @hime5 fu4-actionlint-rules.cron.search-days */
const SEARCH_DAYS = 1830;

/** @hime5 fu4-actionlint-rules.cron.hours */
const HOURS = 24;

/** @hime5 fu4-actionlint-rules.cron.minutes */
const MINUTES = 60;

/** @hime5 fu4-actionlint-rules.cron.seconds */
const SECONDS = 60;

/** @hime5 fu4-actionlint-rules.cron.day-ms */
const DAY_MS = 86_400_000;

/** @hime5 fu4-actionlint-rules.cron.ms */
const MS = 1000;

/** @hime5 fu4-actionlint-rules.cron.day-start */
const DAY_START = 0;

/** @hime5 fu4-actionlint-rules.cron.epoch */
const EPOCH = 0;

/** @hime5 fu4-actionlint-rules.cron.earlier-fire */
const EARLIER_FIRE = 0;

/** @hime5 fu4-actionlint-rules.cron.last-of-cycle */
const LAST_OF_CYCLE = 1;

/** @hime5 fu4-actionlint-rules.cron.day-after */
const DAY_AFTER = 1;

/** @hime5 fu4-actionlint-rules.cron.later-fire */
const LATER_FIRE = 1;

/** @hime5 fu4-actionlint-rules.cron.fires */
const FIRES = 2;

const has = (field: Field, value: number): boolean => Arr.contains(field.values, value);

const dayMatches = (schedule: Schedule, parts: DateTime.DateTime.PartsWithWeekday): boolean => {
  const day = has(schedule.day, parts.day);
  const weekday = has(schedule.weekday, parts.weekDay);
  if (schedule.day.star || schedule.weekday.star) {
    return day && weekday;
  }
  return day || weekday;
};

const isActive = (schedule: Schedule, days: number): boolean => {
  const parts = DateTime.toPartsUtc(DateTime.makeUnsafe(days * DAY_MS));
  return has(schedule.month, parts.month) && dayMatches(schedule, parts);
};

const firesOn = (schedule: Schedule, days: number): readonly number[] => {
  const fires: number[] = [];
  for (const hour of Arr.range(DAY_START, HOURS - LAST_OF_CYCLE)) {
    for (const minute of Arr.range(DAY_START, MINUTES - LAST_OF_CYCLE)) {
      if (has(schedule.hour, hour) && has(schedule.minute, minute)) {
        fires.push((days * DAY_MS) / MS + (hour * MINUTES + minute) * SECONDS);
      }
    }
  }
  return fires;
};

export const intervalSeconds = (schedule: Schedule): Option.Option<number> => {
  const fires: number[] = [];
  for (let days = EPOCH; days < SEARCH_DAYS && fires.length < FIRES; days += DAY_AFTER) {
    if (isActive(schedule, days)) {
      fires.push(
        ...pipe(
          firesOn(schedule, days),
          Arr.filter((at) => at !== EPOCH),
        ),
      );
    }
  }
  return Option.map(
    Option.all([Arr.get(fires, EARLIER_FIRE), Arr.get(fires, LATER_FIRE)]),
    ([first, second]) => second - first,
  );
};

import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { ScheduleEvent } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { Fail } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, Result, String as Str } from "effect";

import { intervalSeconds, parseCron } from "#/cron/index.ts";

/** @hime5 fu4-actionlint-rules.trigger-rules.min-interval */
const MIN_INTERVAL = 300;

/** @hime5 fu4-actionlint-rules.trigger-rules.reserved-zones */
const RESERVED = new Set(["utc", "local"]);

const checkCron =
  (fail: Fail) =>
  (spec: Text): void => {
    const parsed = parseCron(spec.value);
    if (Result.isFailure(parsed)) {
      fail(spec, `invalid CRON format ${quote(spec.value)} in schedule event: ${parsed.failure}`);
      return;
    }
    const tooShort = Option.filter(
      intervalSeconds(parsed.success),
      (seconds) => seconds < MIN_INTERVAL,
    );
    for (const seconds of Option.toArray(tooShort)) {
      fail(
        spec,
        `scheduled job runs too frequently. it runs once per ${String(seconds)} seconds. the shortest interval is once every 5 minutes`,
      );
    }
  };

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

const checkTimezone =
  (fail: Fail) =>
  (timezone: Text): void => {
    if (!isValidZone(timezone.value)) {
      fail(
        timezone,
        `invalid timezone ${quote(timezone.value)} in schedule event. it must be a valid IANA timezone name`,
      );
    }
  };

export const checkSchedule =
  (fail: Fail) =>
  (event: ScheduleEvent): void => {
    for (const schedule of event.schedules) {
      checkCron(fail)(schedule.cron);
      for (const timezone of Option.toArray(Option.fromNullishOr(schedule.timezone))) {
        checkTimezone(fail)(timezone);
      }
    }
  };

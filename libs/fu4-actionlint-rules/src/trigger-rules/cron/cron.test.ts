import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, Option, Record as Rec, Result, pipe } from "effect";
import { constantFrom, integer, nat, oneof, record } from "fast-check";

import { intervalSeconds, parseCron } from "./index.ts";

/** @hime5 fu4-actionlint-rules.test.cron.runs */
const RUNS = 100;

/** @hime5 fu4-actionlint-rules.test.cron.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-actionlint-rules.test.cron.both-ends */
const BOTH_ENDS = 1;

/** @hime5 fu4-actionlint-rules.test.cron.every-value */
const EVERY_VALUE = 1;

/** @hime5 fu4-actionlint-rules.test.cron.days-from-one */
const DAYS_FROM_ONE = 1;

/** @hime5 fu4-actionlint-rules.test.cron.following-run */
const FOLLOWING_RUN = 1;

/** @hime5 fu4-actionlint-rules.test.cron.on-step */
const ON_STEP = 0;

/** @hime5 fu4-actionlint-rules.test.cron.epoch */
const EPOCH = 0;

/** @hime5 fu4-actionlint-rules.test.cron.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-actionlint-rules.test.cron.interval */
const INTERVAL = "interval";

/** @hime5 fu4-actionlint-rules.test.cron.message */
const MESSAGE = "message";

/** @hime5 fu4-actionlint-rules.test.cron.accepted */
const ACCEPTED = "accepted";

/** @hime5 fu4-actionlint-rules.test.cron.never */
const NEVER = "never";

/** @hime5 fu4-actionlint-rules.test.cron.time */
const TIME = { hour: 60, day: 1440, minuteSeconds: 60, daySeconds: 86_400 };

/** @hime5 fu4-actionlint-rules.test.cron.first-year */
const FIRST_YEAR = 1970;

/** @hime5 fu4-actionlint-rules.test.cron.last-year */
const LAST_YEAR = 1975;

/** @hime5 fu4-actionlint-rules.test.cron.days-searched */
const DAYS_SEARCHED = 1830;

/** @hime5 fu4-actionlint-rules.test.cron.days-with-two-runs */
const DAYS_WITH_TWO_RUNS = 3;

/** @hime5 fu4-actionlint-rules.test.cron.week */
const WEEK = { length: 7, thursday: 4 };

/** @hime5 fu4-actionlint-rules.test.cron.leap-year */
const LEAP_YEAR = 1972;

/** @hime5 fu4-actionlint-rules.test.cron.month-lengths */
const MONTH_LENGTHS: Readonly<Record<string, number>> = {
  "1": 31,
  "2": 28,
  "3": 31,
  "4": 30,
  "5": 31,
  "6": 30,
  "7": 31,
  "8": 31,
  "9": 30,
  "10": 31,
  "11": 30,
  "12": 31,
};

/** @hime5 fu4-actionlint-rules.test.cron.february */
const FEBRUARY = "2";

/** @hime5 fu4-actionlint-rules.test.cron.range */
interface Range {
  readonly min: number;
  readonly max: number;
  readonly names: readonly string[];
}

/** @hime5 fu4-actionlint-rules.test.cron.ranges */
const RANGES = {
  minute: { min: 0, max: 59, names: [] },
  hour: { min: 0, max: 23, names: [] },
  day: { min: 1, max: 31, names: [] },
  month: { min: 1, max: 12, names: ["jan", "Dec"] },
  weekday: { min: 0, max: 6, names: ["sun", "SAT"] },
} as const satisfies Readonly<Record<string, Range>>;

type FieldName = keyof typeof RANGES;

/** @hime5 fu4-actionlint-rules.test.cron.entry */
interface Entry {
  readonly form: "every" | "steps" | "one" | "two" | "span";
  readonly start: number;
  readonly length: number;
  readonly step: number;
}

/** @hime5 fu4-actionlint-rules.test.cron.entries */
type Entries = Readonly<Record<FieldName, Entry>>;

/** @hime5 fu4-actionlint-rules.test.cron.field */
interface Field {
  readonly text: string;
  readonly star: boolean;
  readonly values: readonly number[];
}

const every = (low: number, high: number, step: number): readonly number[] =>
  pipe(
    Arr.range(low, high),
    Arr.filter((value) => (value - low) % step === ON_STEP),
  );

const fieldOf = ({ min, max }: Range, { form, start, length, step }: Entry): Field => {
  const low = min + (start % (max - min + BOTH_ENDS));
  const high = Math.min(low + length, max);
  const fields: Readonly<Record<Entry["form"], Field>> = {
    every: { text: "*", star: true, values: every(min, max, EVERY_VALUE) },
    steps: { text: `*/${String(step)}`, star: step === EVERY_VALUE, values: every(min, max, step) },
    one: { text: String(low), star: false, values: [low] },
    two: { text: `${String(high)},${String(low)}`, star: false, values: [low, high] },
    span: {
      text: `${String(low)}-${String(high)}/${String(step)}`,
      star: false,
      values: every(low, high, step),
    },
  };
  return fields[form];
};

const fieldsOf = (entries: Entries): Readonly<Record<FieldName, Field>> => ({
  minute: fieldOf(RANGES.minute, entries.minute),
  hour: fieldOf(RANGES.hour, entries.hour),
  day: fieldOf(RANGES.day, entries.day),
  month: fieldOf(RANGES.month, entries.month),
  weekday: fieldOf(RANGES.weekday, entries.weekday),
});

const specOf = ({ minute, hour, day, month, weekday }: ReturnType<typeof fieldsOf>): string =>
  `${minute.text} ${hour.text} ${day.text} ${month.text} ${weekday.text}`;

const monthLength = (year: number, month: string, length: number): number =>
  length + Number(month === FEBRUARY && year === LEAP_YEAR);

/** @hime5 fu4-actionlint-rules.test.cron.calendar */
const CALENDAR = pipe(
  Arr.range(FIRST_YEAR, LAST_YEAR),
  Arr.flatMap((year) =>
    Arr.flatMap(Rec.toEntries(MONTH_LENGTHS), ([month, length]) =>
      Arr.makeBy(monthLength(year, month, length), (index) => ({
        month: Number(month),
        day: index + DAYS_FROM_ONE,
      })),
    ),
  ),
  Arr.map((date, index) => ({ ...date, index, weekday: (index + WEEK.thursday) % WEEK.length })),
  Arr.take(DAYS_SEARCHED),
);

type RunDays = typeof CALENDAR;

const runDays = ({ day, month, weekday }: ReturnType<typeof fieldsOf>): RunDays =>
  pipe(
    CALENDAR,
    Arr.filter((date) => {
      const isDay = Arr.contains(day.values, date.day);
      const isWeekday = Arr.contains(weekday.values, date.weekday);
      const isBoth = isDay && isWeekday;
      const isEither = (isDay || isWeekday) && !day.star && !weekday.star;
      return Arr.contains(month.values, date.month) && (isBoth || isEither);
    }),
    Arr.take(DAYS_WITH_TWO_RUNS),
  );

const firstGap = (fields: ReturnType<typeof fieldsOf>): number | string => {
  const times = pipe(
    Arr.makeBy(TIME.day, (minute) => minute),
    Arr.filter((minute) => Arr.contains(fields.hour.values, Math.floor(minute / TIME.hour))),
    Arr.filter((minute) => Arr.contains(fields.minute.values, minute % TIME.hour)),
  );
  const runs = pipe(
    runDays(fields),
    Arr.cartesian(times),
    Arr.map(([{ index }, minute]) => index * TIME.daySeconds + minute * TIME.minuteSeconds),
    Arr.filter((at) => at > EPOCH),
  );
  return pipe(
    Arr.zipWith(runs, Arr.drop(runs, FOLLOWING_RUN), (first, second) => second - first),
    Arr.head,
    Option.getOrElse(() => NEVER),
  );
};

/** @hime5 fu4-actionlint-rules.test.cron.entry-arbitrary */
const entry = record({
  form: constantFrom<Entry["form"][]>("every", "steps", "one", "two", "span"),
  start: nat({ max: 59 }),
  length: nat({ max: 20 }),
  step: integer({ min: 1, max: 20 }),
});

oracleProperty<Entries, readonly Observation[]>({
  id: "fu4-rules.cron.interval",
  owns: [
    "src/trigger-rules/cron/interval.ts#intervalSeconds",
    "src/trigger-rules/cron/field.ts#fieldOf",
  ],
  law: {
    statement:
      "intervalSeconds gives the seconds between the first two runs of a schedule after 1970-01-01T00:00Z, or nothing when the schedule does not run twice in 1830 days. A day runs when both the day and the weekday hold if one of them is a star, and when either holds otherwise.",
    authority: "robfig/cron v3, which actionlint uses to read schedules",
    limits: "Fields with one entry or two values. The law on wrong entries covers names.",
  },
  histories: {
    arbitrary: record({ minute: entry, hour: entry, day: entry, month: entry, weekday: entry }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (entries) => [{ checkpoint: INTERVAL, value: firstGap(fieldsOf(entries)) }],
  driver: (entries, observe) => {
    const spec = specOf(fieldsOf(entries));
    observe(
      INTERVAL,
      pipe(
        parseCron(spec),
        Result.getOrThrow,
        intervalSeconds,
        Option.getOrElse(() => NEVER),
      ),
    );
  },
  check: (_entries, observations, expected) =>
    differs(INTERVAL, "first gap", observations, expected) ?? pass,
});

/** @hime5 fu4-actionlint-rules.test.cron.fault */
interface Fault {
  readonly field: FieldName;
  readonly text: string;
  readonly length: number;
}

const wrongNumber = ({ min, max }: Range, text: string): string => {
  if (Number(text) < min) {
    return `beginning of range (${text}) below minimum (${String(min)}): ${text}`;
  }
  if (Number(text) > max) {
    return `end of range (${text}) above maximum (${String(max)}): ${text}`;
  }
  return ACCEPTED;
};

const wrongEntry = (range: Range, text: string): string => {
  if (/^\d+$/u.test(text)) {
    return wrongNumber(range, text);
  }
  if (Arr.contains(range.names, text)) {
    return ACCEPTED;
  }
  return `failed to parse int from ${text}: strconv.Atoi: parsing "${text}": invalid syntax`;
};

const textsOf = ({ field, text, length }: Fault): readonly string[] =>
  pipe(
    [...Rec.keys(RANGES), "sixth", "seventh"],
    Arr.map((name) => {
      if (name === field) {
        return text;
      }
      return "*";
    }),
    Arr.take(length),
  );

const messageOf = (fault: Fault): string => {
  const texts = textsOf(fault);
  if (texts.length !== Rec.size(RANGES)) {
    return `expected exactly 5 fields, found ${String(texts.length)}: [${Arr.join(texts, " ")}]`;
  }
  return wrongEntry(RANGES[fault.field], fault.text);
};

/** @hime5 fu4-actionlint-rules.test.cron.field-arbitrary */
const field = constantFrom(...Rec.keys(RANGES));

/** @hime5 fu4-actionlint-rules.test.cron.length-arbitrary */
const length = oneof(constantFrom(Rec.size(RANGES)), integer({ min: 1, max: 7 }));

/** @hime5 fu4-actionlint-rules.test.cron.text-arbitrary */
const text = oneof(
  nat({ max: 99 }).map(String),
  constantFrom("x", "foo", "1a", "jan", "Dec", "sun", "SAT"),
);

oracleProperty<Fault, readonly Observation[]>({
  id: "fu4-rules.cron.messages",
  owns: ["src/trigger-rules/cron/schedule.ts#parseCron", "src/trigger-rules/cron/field.ts#fieldOf"],
  law: {
    statement:
      "parseCron rejects a schedule that has not five fields, a number outside the range of its field and a word that is no name of its field, each in the wording of robfig/cron.",
    authority: "robfig/cron v3, which actionlint uses to read schedules",
    limits: "One wrong entry in one field; the other fields are stars.",
  },
  histories: {
    arbitrary: record({ field, text, length }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (fault) => [{ checkpoint: MESSAGE, value: messageOf(fault) }],
  driver: (fault, observe) => {
    const parsed = parseCron(Arr.join(textsOf(fault), " "));
    observe(
      MESSAGE,
      Result.match(parsed, { onFailure: (error) => error, onSuccess: () => ACCEPTED }),
    );
  },
  check: (_fault, observations, expected) =>
    differs(MESSAGE, "wording", observations, expected) ?? pass,
});

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";

/** @hime5 fu4-rules.test.timezones.services */
const services = ManagedRuntime.make(nodeServices);

/** @hime5 fu4-rules.test.timezones.timezone-line */
const TIMEZONE_LINE = 4;

afterAll(() => services.dispose());

const linesIn = Effect.fn(function* linesIn(timezone: string) {
  const found = yield* lintFiles(fu4(), {
    files: {
      ".github/workflows/ci.yml": `on:\n  schedule:\n    - cron: "0 0 * * *"\n      timezone: "${timezone}"\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n`,
    },
    settings: actionlint(),
  });
  return pipe(
    found,
    Arr.map(({ line }) => line),
  );
});

test.each(["JST", "PST", "+09:00", "-0500", ""])("%j is no IANA timezone name", (timezone) =>
  Effect.gen(function* refused() {
    const lines = yield* linesIn(timezone);

    expect(lines).toStrictEqual([TIMEZONE_LINE]);
  }).pipe(services.runPromise),
);

test.each(["Asia/Tokyo", "EST", "Japan", "Etc/GMT+9"])("%s is an IANA timezone name", (timezone) =>
  Effect.gen(function* accepted() {
    const lines = yield* linesIn(timezone);

    expect(lines).toStrictEqual([]);
  }).pipe(services.runPromise),
);

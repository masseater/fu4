import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { withoutDocs } from "@r_masseater/fu4-upstream-cases/actionlint-output";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";

/** @hime5 fu4-rules.test.step-keys.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

const reportsOf = Effect.fn(function* reportsOf(text: string) {
  const found = yield* lintFiles(fu4(), {
    files: { ".github/workflows/ci.yml": text },
    settings: actionlint(),
  });
  return pipe(
    found,
    Arr.map(({ line, column, message }) => ({
      line,
      column,
      message: withoutDocs(message),
    })),
  );
});

const jobWith = (keys: string): string =>
  `on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n${keys}`;

test("a job takes the keys that GitHub added after actionlint was released", () =>
  Effect.gen(function* accepted() {
    const found = yield* reportsOf(
      jobWith(`    cancel-timeout-minutes: 3
    concurrency:
      group: test
      queue: max
    services:
      db:
        image: postgres
        command: postgres -c fsync=off
        entrypoint: /docker-entrypoint.sh
    steps:
      - run: ./serve
        id: server
        background: true
      - parallel:
          - run: ./lint
          - run: ./test
            id: tests
      - wait: server
      - wait: [server]
        continue-on-error: true
      - wait-all:
      - name: Stop
        cancel: server
      - run: echo "\${{ steps.tests.outputs.count }}"
`),
    );

    expect(found).toStrictEqual([]);
  }).pipe(services.runPromise));

test("a step in parallel is checked like any other step", () =>
  Effect.gen(function* checked() {
    const found = yield* reportsOf(
      jobWith("    steps:\n      - parallel:\n          - run: echo\n            wiht: {}\n"),
    );

    expect(found).toStrictEqual([
      {
        line: 8,
        column: 13,
        message:
          'unexpected key "wiht" for step to run shell command. expected one of "background", "continue-on-error", "env", "id", "if", "name", "run", "shell", "timeout-minutes", "working-directory"',
      },
    ]);
  }).pipe(services.runPromise));

test("a step that waits takes no condition", () =>
  Effect.gen(function* refused() {
    const found = yield* reportsOf(
      jobWith(
        "    steps:\n      - run: ./serve\n        id: server\n      - wait: server\n        if: always()\n",
      ),
    );

    expect(found).toStrictEqual([
      {
        line: 9,
        column: 9,
        message:
          'unexpected key "if" for step with "wait". expected one of "continue-on-error", "id", "name", "wait"',
      },
    ]);
  }).pipe(services.runPromise));

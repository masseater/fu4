import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { withoutDocs } from "@r_masseater/fu4-upstream-cases/actionlint-output";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";

/** @hime5 fu4-rules.test.cache-mode.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

const inWorkflow = (mode: string): string =>
  `on: push\ncache-mode: ${mode}\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n`;

const inJob = (mode: string): string =>
  `on: push\njobs:\n  test:\n    cache-mode: ${mode}\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n`;

const inCall = (mode: string): string =>
  `on: push\njobs:\n  test:\n    cache-mode: ${mode}\n    uses: octo-org/example/.github/workflows/test.yml@v1\n`;

const reportsOf = Effect.fn(function* reportsOf(text: string) {
  const found = yield* lintFiles(fu4(), {
    files: { ".github/workflows/ci.yml": text },
    settings: actionlint(),
  });
  return pipe(
    found,
    Arr.map(({ rule, line, column, message }) => ({
      rule,
      line,
      column,
      message: withoutDocs(message),
    })),
  );
});

test.each([
  { place: "a workflow", written: inWorkflow },
  { place: "a job", written: inJob },
  { place: "a job that calls a reusable workflow", written: inCall },
])("$place takes each cache mode that GitHub documents", ({ written }) =>
  Effect.gen(function* accepted() {
    const found = yield* Effect.forEach(
      ["read", "write", "write-only", "none"],
      (mode) => reportsOf(written(mode)),
      { concurrency: 1 },
    );

    expect(Arr.flatten(found)).toStrictEqual([]);
  }).pipe(services.runPromise),
);

test.each([
  {
    wrong: "writeonly",
    message:
      '"writeonly" is invalid as cache mode. available values are "read", "write", "write-only", "none"',
  },
  {
    wrong: "Read",
    message:
      '"Read" is invalid as cache mode. available values are "read", "write", "write-only", "none"',
  },
  {
    wrong: `\${{ github.ref_protected && 'write' || 'read' }}`,
    message: `"\${{ github.ref_protected && 'write' || 'read' }}" is invalid as cache mode. available values are "read", "write", "write-only", "none"`,
  },
  {
    wrong: '""',
    message: "string should not be empty",
  },
  {
    wrong: "[read]",
    message: 'expected scalar node for string value but found sequence node with "!!seq" tag',
  },
])("a cache mode of $wrong fails in a workflow and in a job", ({ wrong, message }) =>
  Effect.gen(function* refused() {
    const workflow = yield* reportsOf(inWorkflow(wrong));
    const job = yield* reportsOf(inJob(wrong));

    expect({ workflow, job }).toStrictEqual({
      workflow: [{ rule: "actionlint/syntax-check", line: 2, column: 13, message }],
      job: [{ rule: "actionlint/syntax-check", line: 4, column: 17, message }],
    });
  }).pipe(services.runPromise),
);

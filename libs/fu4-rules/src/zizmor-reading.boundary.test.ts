import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, Option, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmor } from "./configs.ts";

/** @hime5 fu4-rules.test.zizmor-reading.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

const rulesIn = Effect.fn(function* rulesIn(text: string) {
  const found = yield* lintFiles(fu4(), {
    files: { ".github/workflows/ci.yml": text },
    settings: zizmor(),
  });
  return pipe(
    found,
    Arr.map(({ rule, line }) => `${String(line)} ${rule}`),
  );
});

const workflow = (on: string, rest: string): string =>
  `name: CI\non: ${on}\npermissions: {}\nconcurrency: { group: ci, cancel-in-progress: true }\njobs:\n  test:\n    name: Test\n    runs-on: ubuntu-latest\n${rest}`;

test.each(["2022-11-28", "0777", "1_000", "<<"])(
  "the audits read a file whose environment holds %s",
  (value) =>
    Effect.gen(function* read() {
      const found = yield* rulesIn(
        workflow(
          "push",
          `    env: { VERSION: ${value} }\n    steps:\n      - run: echo "\${{ github.head_ref }}"\n`,
        ),
      );

      expect(found).toStrictEqual(["11 zizmor/template-injection"]);
    }).pipe(services.runPromise),
);

test("a reusable workflow that declares nothing may use secrets outside an environment", () =>
  Effect.gen(function* called() {
    const steps = `    steps:\n      - run: ./deploy\n        env: { TOKEN: "\${{ secrets.TOKEN }}" }\n`;
    const found = yield* rulesIn(workflow("{ workflow_call: }", steps));

    expect(found).toStrictEqual([]);
  }).pipe(services.runPromise));

test("only the last of two jobs with one id is audited", () =>
  Effect.gen(function* repeated() {
    const found = yield* rulesIn(
      workflow(
        "push",
        `    steps:\n      - run: echo "\${{ github.head_ref }}"\n  test:\n    name: Test\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n`,
      ),
    );

    expect(found).toStrictEqual(["11 actionlint/syntax-check"]);
  }).pipe(services.runPromise));

test.each([
  ["{ branches: [main], tags: }", ["2 actionlint/syntax-check"]],
  ["{ branches: [main], tags: [v1] }", ["10 zizmor/cache-poisoning"]],
])("a push with %s publishes a release only when it names tags", (push, expected) =>
  Effect.gen(function* pushed() {
    const steps = `    steps:\n      - uses: PyO3/maturin-action@e83996d129638aa358a18fbd1dfb82f0b0fb5d3b # v1.51.0\n        with: { sccache: true }\n`;
    const found = yield* rulesIn(workflow(`{ push: ${push} }`, steps));

    expect(found).toStrictEqual(expected);
  }).pipe(services.runPromise),
);

/** @hime5 fu4-rules.test.zizmor-reading.env-write */
const ENV_WRITE = "echo VERSION=$VERSION >> $GITHUB_ENV";

test.each([
  {
    script: "on one line",
    step: `run: ${ENV_WRITE}`,
    length: Option.some(`run: ${ENV_WRITE}`.length),
  },
  { script: "in a block", step: `run: |\n          ${ENV_WRITE}`, length: Option.none() },
])("a finding about a script $script has a length only within its line", ({ step, length }) =>
  Effect.gen(function* measured() {
    const found = yield* lintFiles(fu4(), {
      files: {
        ".github/workflows/ci.yml": workflow(
          "pull_request_target",
          `    steps:\n      - ${step}\n`,
        ),
      },
      settings: zizmor(),
    });
    const lengths = pipe(
      found,
      Arr.filter(({ rule }) => rule === "zizmor/github-env"),
      Arr.map((each) => Option.fromNullishOr(each.length)),
    );

    expect(lengths).toStrictEqual([length]);
  }).pipe(services.runPromise),
);

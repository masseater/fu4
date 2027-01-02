import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, String as Str, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmorWith } from "./plugin.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-places.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-zizmor-audits.test.zizmor-places.one-character */
const ONE_CHARACTER = 1;

/** @hime5 fu4-zizmor-audits.test.zizmor-places.counted-from-one */
const COUNTED_FROM_ONE = 1;

/** @hime5 fu4-zizmor-audits.test.zizmor-places.script */
const SCRIPT = `echo "\${{ github.head_ref }}"`;

const marked = Effect.fn(function* marked(rule: string, text: string) {
  const found = yield* lintFiles(fu4(), {
    files: { ".github/workflows/ci.yml": text },
    settings: {
      plugins: { zizmor: zizmorWith({}).plugin },
      rules: { [`zizmor/${rule}`]: "error" },
    },
  });
  const lines = Str.split(text, "\n");
  return pipe(
    found,
    Arr.map(({ line = COUNTED_FROM_ONE, column = COUNTED_FROM_ONE, length = ONE_CHARACTER }) => {
      const start = column - COUNTED_FROM_ONE;
      return `${String(line)}: ${Str.slice(start, start + length)(lines[line - COUNTED_FROM_ONE] ?? "")}`;
    }),
  );
});

test.each([
  { form: "a block mapping", on: "\n  pull_request_target:", place: "2: pull_request_target" },
  { form: "a quoted key", on: "\n  'pull_request_target': {}", place: "2: 'pull_request_target'" },
  { form: "an explicit key", on: "\n  ? pull_request_target", place: "2: pull_request_target" },
  {
    form: "a flow mapping without the value",
    on: "{ push: , pull_request_target }",
    place: "1: pull_request_target",
  },
  {
    form: "a flow mapping with an empty value",
    on: "{ pull_request_target: }",
    place: "1: pull_request_target",
  },
  { form: "a list", on: "[push, pull_request_target]", place: "1: pull_request_target" },
  { form: "one name", on: "pull_request_target", place: "1: on: pull_request_target" },
])("marks the trigger written as $form", ({ on, place }) =>
  Effect.gen(function* trigger() {
    const text = `on: ${on}\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n`;
    const places = yield* marked("dangerous-triggers", text);

    expect(places).toStrictEqual([place]);
  }).pipe(services.runPromise),
);

test.each([
  { form: "a step in braces", steps: ` [{ run: '${SCRIPT}' }]`, line: 5 },
  { form: "a step that is one pair of a flow list", steps: ` [run: '${SCRIPT}']`, line: 5 },
  {
    form: "a step that an alias repeats",
    steps: `\n      - &step\n        run: ${SCRIPT}\n      - *step`,
    line: 7,
  },
  {
    form: "a script that an alias repeats",
    steps: `\n      - run: &script ${SCRIPT}\n      - run: *script`,
    line: 6,
  },
  {
    form: "a script whose anchor is set again",
    steps: `\n      - run: &script echo\n      - run: *script\n      - run: &script ${SCRIPT}\n      - run: *script`,
    line: 8,
  },
  { form: "a script with a tag", steps: `\n      - run: !!str ${SCRIPT}`, line: 6 },
])("marks the expression once in $form", ({ steps, line }) =>
  Effect.gen(function* expression() {
    const text = `on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:${steps}\n`;
    const places = yield* marked("template-injection", text);

    expect(places).toStrictEqual([`${String(line)}: github.head_ref`]);
  }).pipe(services.runPromise),
);

test("marks an action that is one pair of a flow list", () =>
  Effect.gen(function* action() {
    const text =
      "on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps: [run: echo, uses: actions/checkout@v4]\n";
    const step = yield* marked("artipacked", text);
    const uses = yield* marked("unpinned-uses", text);

    expect(step).toStrictEqual(["5: uses: actions/checkout@v4"]);
    expect(uses).toStrictEqual(["5: actions/checkout@v4"]);
  }).pipe(services.runPromise));

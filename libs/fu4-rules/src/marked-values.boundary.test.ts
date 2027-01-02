import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, Option, String as Str, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { recommended } from "./configs.ts";

type Diagnostic = Effect.Success<ReturnType<typeof lintFiles>>[number];

/** @hime5 fu4-rules.test.marked-values.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.marked-values.start */
const START = 0;

/** @hime5 fu4-rules.test.marked-values.counted-from-one */
const COUNTED_FROM_ONE = 1;

/** @hime5 fu4-rules.test.marked-values.expression */
const EXPRESSION = "actionlint/expression";

/** @hime5 fu4-rules.test.marked-values.syntax */
const SYNTAX = "actionlint/syntax-check";

/** @hime5 fu4-rules.test.marked-values.glob */
const GLOB = "actionlint/glob";

/** @hime5 fu4-rules.test.marked-values.injection */
const INJECTION = "zizmor/template-injection";

/** @hime5 fu4-rules.test.marked-values.title */
const TITLE = "github.event.issue.title";

/** @hime5 fu4-rules.test.marked-values.body */
const BODY = "github.event.issue.body";

const workflowOf = (...steps: readonly string[]): string =>
  `on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n${Arr.join(steps, "\n")}\n`;

const jobOf = (...lines: readonly string[]): string =>
  `on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n${Arr.join(lines, "\n")}\n    steps:\n      - run: echo\n`;

const branchesOf = (branches: string): string =>
  `on:\n  push:\n    branches: ${branches}\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n`;

const markIn =
  (text: string) =>
  ({ line = COUNTED_FROM_ONE, column = COUNTED_FROM_ONE, length }: Diagnostic): string => {
    const rest = pipe(
      Arr.get(Str.split("\n")(text), line - COUNTED_FROM_ONE),
      Option.getOrElse(() => ""),
      Str.slice(column - COUNTED_FROM_ONE),
    );
    return Str.slice(START, length)(rest);
  };

const marksOf = Effect.fn(function* marksOf(text: string, rule: string) {
  const found = yield* lintFiles(fu4(), {
    files: { ".github/workflows/ci.yml": text },
    settings: recommended(),
  });
  return pipe(
    found,
    Arr.filter((each) => each.rule === rule),
    Arr.map(markIn(text)),
  );
});

test.each([
  {
    about: "the untrusted input alone on a line with another expression",
    rule: EXPRESSION,
    text: workflowOf(`      - run: echo "\${{ ${TITLE} }}" "\${{ ${BODY} }}" # prints both`),
    marks: [TITLE],
  },
  {
    about: "each expression that an audit reports on a line",
    rule: INJECTION,
    text: workflowOf(`      - run: echo "\${{ ${TITLE} }}" "\${{ ${BODY} }}" # prints both`),
    marks: [TITLE, BODY],
  },
  {
    about: "the name of an unknown input",
    rule: "actionlint/action",
    text: workflowOf(
      "      - uses: actions/setup-node@v4",
      "        with: { node-version: 26, cahce: pnpm }",
    ),
    marks: ["cahce"],
  },
  {
    about: "the quotes with the value they hold",
    rule: "actionlint/env-var",
    text: jobOf(`    env: { "FOO BAR": "a", BAZ: "b" }`),
    marks: [`"FOO BAR"`],
  },
  {
    about: "a whole mapping on one line",
    rule: SYNTAX,
    text: workflowOf("      - run: { a: b } # not a script"),
    marks: ["{ a: b }"],
  },
  {
    about: "a whole block mapping on one line",
    rule: SYNTAX,
    text: workflowOf("      - run:", "          a: b # not a script"),
    marks: ["a: b"],
  },
  {
    about: "the first line to its end for a mapping of several lines",
    rule: SYNTAX,
    text: workflowOf("      - run:", "          a: b # not", "          c: d # a script"),
    marks: ["a: b # not"],
  },
  {
    about: "an expression on its own line of a script of several lines",
    rule: EXPRESSION,
    text: workflowOf("      - run: >-", `          echo \${{ ${TITLE} }}`, "          echo"),
    marks: [`${TITLE} }}`],
  },
  {
    about: "a repeated matrix value that is a mapping",
    rule: "actionlint/matrix",
    text: jobOf(
      "    strategy:",
      "      matrix:",
      "        node:",
      "          - major: 24",
      "          - major: 24 # again",
    ),
    marks: ["major: 24"],
  },
  {
    about: "the rest of a pattern from the character it goes wrong at",
    rule: GLOB,
    text: branchesOf(`["main", "v*.*.*+", 'fix ^one']`),
    marks: ["+", " ^one", "^one"],
  },
  {
    about: "the character that an expression cannot have",
    rule: EXPRESSION,
    text: workflowOf(`      - run: echo "\${{ github.actor = 'me' }}"`),
    marks: [" "],
  },
  {
    about: "the token that an expression cannot have there",
    rule: EXPRESSION,
    text: workflowOf(`      - run: echo "\${{ contains(github.actor }}"`),
    marks: ["}}"],
  },
  {
    about: "every token left after an expression",
    rule: EXPRESSION,
    text: workflowOf(`      - run: echo "\${{ github.actor github.ref }}"`),
    marks: ["github.ref"],
  },
  {
    about: "the call, the access and the argument that an expression gets wrong",
    rule: EXPRESSION,
    text: workflowOf(
      `      - run: echo "\${{ nothing(github.actor) }}"`,
      `      - run: echo "\${{ github['foo'] == 'a' }}"`,
      `      - run: echo "\${{ startsWith(github.event, 'a') || github.bar.baz }}"`,
      `      - run: echo "\${{ github.event.commits.*.message }}"`,
    ),
    marks: [
      "nothing(github.actor)",
      "github['foo']",
      "github.event",
      "github.bar",
      "github.event.commits.*.message",
    ],
  },
  {
    about: "the placeholder whose value is an object",
    rule: EXPRESSION,
    text: workflowOf(`      - run: echo "\${{ github.actor }} \${{ github.event }}" # an object`),
    marks: [`\${{ github.event }}`],
  },
  {
    about: "an expression that a condition holds without a placeholder",
    rule: EXPRESSION,
    text: workflowOf("      - if: github.foo == 'a' # typo", "        run: echo"),
    marks: ["github.foo"],
  },
  {
    about: "an expression that a quoted condition holds",
    rule: EXPRESSION,
    text: workflowOf(`      - if: "github.foo == 'a'" # typo`, "        run: echo"),
    marks: ["github.foo"],
  },
  {
    about: "an expression on its own line of a condition of several lines",
    rule: EXPRESSION,
    text: workflowOf(
      "      - if: |",
      "          github.actor == 'a' &&",
      "          github.foo == 'b'",
      "        run: echo",
    ),
    marks: ["github.foo == 'b'"],
  },
  {
    about: "a removed command on its own line of a script",
    rule: "actionlint/deprecated-commands",
    text: workflowOf("      - run: |", "          echo a", "          echo ::add-path::b"),
    marks: ["::add-path::b"],
  },
  {
    about: "nothing after a condition that stops short",
    rule: EXPRESSION,
    text: workflowOf("      - if: github.actor == # typo", "        run: echo"),
    marks: [""],
  },
  {
    about: "nothing at the end of a line that leaves a string open",
    rule: EXPRESSION,
    text: workflowOf("      - run: echo ${{ 'a # b"),
    marks: [""],
  },
  {
    about: "to the end of the line when the text is not written as it is read",
    rule: EXPRESSION,
    text: workflowOf(`      - run: "echo \\t\${{ ${TITLE} }}" # a tab`),
    marks: [`${TITLE} }}" # a tab`],
  },
  {
    about: "a step that the audit reports, without the comment after it",
    rule: "zizmor/artipacked",
    text: workflowOf("      - run: echo", "      - uses: actions/checkout@v4 # the last step"),
    marks: ["uses: actions/checkout@v4"],
  },
])("marks $about", ({ rule, text, marks }) =>
  Effect.gen(function* marked() {
    const found = yield* marksOf(text, rule);

    expect(found).toStrictEqual(marks);
  }).pipe(services.runPromise),
);

test.each([
  {
    about: "an expression",
    rule: EXPRESSION,
    text: workflowOf(`      - run: echo "😀 \${{ '😀' && ${TITLE} }}" # prints it`),
    marks: [TITLE],
  },
  {
    about: "an audited expression",
    rule: INJECTION,
    text: workflowOf(`      - run: echo "😀 \${{ ${TITLE} }}" # prints it`),
    marks: [TITLE],
  },
  {
    about: "a key",
    rule: "actionlint/env-var",
    text: jobOf(`    env: { "😀": "a", "FOO BAR": "b" }`),
    marks: [`"FOO BAR"`],
  },
  {
    about: "a pattern",
    rule: GLOB,
    text: branchesOf(`["😀😀 main"]`),
    marks: [" main"],
  },
])("marks $about after an emoji", ({ rule, text, marks }) =>
  Effect.gen(function* marked() {
    const found = yield* marksOf(text, rule);

    expect(found).toStrictEqual(marks);
  }).pipe(services.runPromise),
);

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { lintText } from "@r_masseater/fu4";
import {
  Array as Arr,
  Effect,
  FileSystem,
  ManagedRuntime,
  Path,
  String as Str,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import type { Fu4Config } from "#/fu4.ts";

import { actionlint, practices, recommended } from "./configs.ts";
import { DOCS } from "./messages.test.fixture.ts";

/** @hime5 fu4-rules.test.composite-steps.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.composite-steps.action-path */
const ACTION = ".github/actions/copy/action.yml";

/** @hime5 fu4-rules.test.composite-steps.workflow-path */
const WORKFLOW = ".github/workflows/copy.yml";

/** @hime5 fu4-rules.test.composite-steps.neighbor-path */
const NEIGHBOR = ".github/actions/greet";

/** @hime5 fu4-rules.test.composite-steps.neighbor */
const GREET = `name: Greet
description: Greets
inputs:
  name:
    required: true
    description: Who to greet
outputs:
  greeting:
    description: What it said
    value: hello
runs:
  using: composite
  steps:
    - run: echo hello
      shell: bash
`;

/** @hime5 fu4-rules.test.composite-steps.both */
const BOTH: Fu4Config = { extends: [actionlint(), practices()] };

const found = Effect.fn(function* found(path: string, text: string, config: Fu4Config = BOTH) {
  const fileSystem = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const root = yield* fileSystem.makeTempDirectory({ prefix: "fu4-composite-steps-" });
  yield* fileSystem.makeDirectory(paths.join(root, NEIGHBOR), { recursive: true });
  yield* fileSystem.writeFileString(paths.join(root, NEIGHBOR, "action.yml"), GREET);
  return yield* lintText({ root, path, text, config });
});

const listed = (indent: string, steps: string): string =>
  pipe(
    Str.split("\n")(steps),
    Arr.map((line) => `${indent}${line}`),
    Arr.join("\n"),
  );

const inAction = (steps: string): string =>
  `name: Copy
description: Copies
inputs:
  target:
    required: true
    description: Where to copy to
runs:
  using: composite
  steps:
${listed("    ", steps)}
`;

const inWorkflow = (steps: string): string =>
  `on:
  workflow_dispatch:
    inputs:
      target:
        type: string
jobs:
  copy:
    runs-on: self-hosted
    steps:
${listed("      ", steps)}
`;

const said = (findings: Effect.Success<ReturnType<typeof found>>): readonly string[] =>
  pipe(
    findings,
    Arr.map(({ rule, message }) => `${rule} ${Str.replace(DOCS, "")(message)}`),
    Arr.sortBy(Str.Order),
  );

const placed = (findings: Effect.Success<ReturnType<typeof found>>): readonly string[] =>
  pipe(
    findings,
    Arr.map(({ line, column, rule }) => `${String(line)}:${String(column)} ${rule}`),
  );

/** @hime5 fu4-rules.test.composite-steps.no-such-input */
const NO_SUCH_INPUT =
  'actionlint/expression property "tagret" is not defined in object type {target: string}';

/** @hime5 fu4-rules.test.composite-steps.unknown-upload-input */
const NO_PTH =
  'actionlint/action input "pth" is not defined in action "actions/upload-artifact@v6". available inputs are "compression-level", "if-no-files-found", "include-hidden-files", "name", "overwrite", "path", "retention-days"';

/** @hime5 fu4-rules.test.composite-steps.missing-upload-input */
const NEEDS_PATH =
  'actionlint/action missing input "path" which is required by action "actions/upload-artifact@v6". all required inputs are "path"';

const unquoted = (at: string): string =>
  `actionlint/shellcheck shellcheck reported issue in this script: SC2086:info:${at}: Double quote to prevent globbing and word splitting`;

/** @hime5 fu4-rules.test.composite-steps.mistakes */
const MISTAKES = [
  {
    mistake: "an input that nobody declares",
    steps: `- shell: bash\n  run: echo "\${{ inputs.tagret }}"`,
    messages: [NO_SUCH_INPUT],
  },
  {
    mistake: "variables without quotes",
    steps: "- shell: bash\n  run: cp -r $TARGET $out",
    messages: [unquoted("1:15"), unquoted("1:7")],
  },
  {
    mistake: "an input that the action does not have",
    steps: "- uses: actions/upload-artifact@v6\n  with:\n    pth: dist",
    messages: [NO_PTH, NEEDS_PATH],
  },
  {
    mistake: "an input that the local action does not have",
    steps: `- uses: ./${NEIGHBOR}\n  with:\n    name: a\n    nmae: b`,
    messages: [
      `actionlint/action input "nmae" is not defined in action "Greet" defined at "./${NEIGHBOR}". available inputs are "name"`,
    ],
  },
  {
    mistake: "an output that the local action does not have",
    steps: `- id: greet\n  uses: ./${NEIGHBOR}\n  with:\n    name: a\n- shell: bash\n  run: echo "\${{ steps.greet.outputs.greting }}"`,
    messages: [
      'actionlint/expression property "greting" is not defined in object type {greeting: string}',
    ],
  },
  {
    mistake: "a script that bash cannot read",
    steps: "- shell: bash\n  run: if true; then echo a",
    messages: [
      'actionlint/shellcheck this script cannot be read as bash: "fi" is missing for this "if"',
    ],
  },
  {
    mistake: "a command that GitHub removed",
    steps: '- shell: bash\n  run: echo "::set-output name=a::b"',
    messages: [
      'actionlint/deprecated-commands workflow command "set-output" was deprecated. use `echo "{name}={value}" >> $GITHUB_OUTPUT` instead: https://docs.github.com/en/actions/using-workflows/workflow-commands-for-github-actions',
    ],
  },
  {
    mistake: "an environment variable with a space in its name",
    steps: "- shell: bash\n  run: echo a\n  env:\n    A B: c",
    messages: [
      "actionlint/env-var environment variable name \"A B\" is invalid. '&', '=' and spaces should not be contained",
    ],
  },
  {
    mistake: "a condition that is always true",
    steps: "- shell: bash\n  run: echo a\n  if: true",
    messages: [
      'actionlint/if-cond constant expression "true" in condition. remove the if: section',
    ],
  },
  {
    mistake: "a shell that no runner has",
    steps: "- shell: bsh\n  run: echo a",
    messages: [
      'actionlint/shell-name shell name "bsh" is invalid. available names are "bash", "cmd", "powershell", "pwsh", "python", "sh"',
    ],
  },
  {
    mistake: "an ID with a space",
    steps: "- id: a b\n  shell: bash\n  run: echo a",
    messages: [
      'actionlint/id invalid step ID "a b". step ID must start with a letter or _ and contain only alphanumeric characters, -, or _',
    ],
  },
  {
    mistake: "the whole history",
    steps: "- uses: actions/checkout@v6\n  with:\n    fetch-depth: 0",
    messages: [
      "practices/full-history-checkout fetches the whole history with `fetch-depth: 0`. The download grows with the repository on every run. Fetch only the commits the job reads.",
    ],
  },
];

test.each(MISTAKES)("reports $mistake in action.yml as in a workflow", ({ steps, messages }) =>
  Effect.gen(function* reportsBoth() {
    const workflow = yield* found(WORKFLOW, inWorkflow(steps));
    const action = yield* found(ACTION, inAction(steps));

    expect({ workflow: said(workflow), action: said(action) }).toStrictEqual({
      workflow: messages,
      action: messages,
    });
  }).pipe(services.runPromise),
);

test("a wrong input is reported next to an action that is not pinned", () =>
  Effect.gen(function* reportsBoth() {
    const text = inAction("- uses: actions/upload-artifact@v6\n  with:\n    pth: dist");
    const findings = yield* found(ACTION, text, recommended());

    expect(placed(findings)).toStrictEqual([
      "10:13 actionlint/action",
      "10:13 zizmor/unpinned-uses",
      "12:9 actionlint/action",
    ]);
  }).pipe(services.runPromise));

test.each([
  {
    script: "a block",
    steps: `- shell: bash\n  run: |\n    echo a\n      echo "\${{ inputs.tagret }}" $b`,
    places: ["13:21 actionlint/expression", "13:39 actionlint/shellcheck"],
  },
  {
    script: "a folded block",
    steps: `- shell: bash\n  run: >-\n    echo a\n    \${{ inputs.tagret }}\n    $b`,
    places: ["13:13 actionlint/expression", "14:9 actionlint/shellcheck"],
  },
  {
    script: "a string with escapes",
    steps: `- shell: bash\n  run: "echo \\"a\\" \${{ inputs.tagret }} $b"`,
    places: ["11:28 actionlint/expression", "11:45 actionlint/shellcheck"],
  },
  {
    script: "an expression over two lines",
    steps: `- shell: bash\n  run: |\n    echo "\${{ inputs.target &&\n      inputs.tagret }}"`,
    places: ["13:11 actionlint/expression"],
  },
  {
    script: "a condition in quotes",
    steps: "- shell: bash\n  run: echo a\n  if: \"inputs.tagret == 'a'\"",
    places: ["12:12 actionlint/expression"],
  },
  {
    script: "an if that no fi closes",
    steps: "- shell: bash\n  run: |\n    echo a\n    if true; then\n      echo b",
    places: ["13:9 actionlint/shellcheck"],
  },
])("points at the place of a finding in $script", ({ steps, places }) =>
  Effect.gen(function* pointsAtThePlace() {
    const findings = yield* found(ACTION, inAction(steps));

    expect(placed(findings)).toStrictEqual(places);
  }).pipe(services.runPromise),
);

const refused = (name: string): string =>
  `context "${name}" is not allowed here. available contexts are "env", "github", "inputs", "job", "matrix", "runner", "steps", "strategy". see https://docs.github.com/en/actions/learn-github-actions/contexts#context-availability for more details`;

test.each([
  "github.action_path",
  "env.A",
  "inputs.target",
  "inputs.TARGET",
  "job.status",
  "matrix.os",
  "runner.temp",
  "strategy.job-index",
  "steps.before.outputs.a",
  "steps.before.outcome",
  "hashFiles('a')",
])("lets an expression in action.yml read %s", (expression) =>
  Effect.gen(function* reportsNothing() {
    const findings = yield* found(
      ACTION,
      inAction(
        `- id: before\n  shell: bash\n  run: echo a\n- shell: bash\n  if: always()\n  env:\n    A: \${{ ${expression} }}\n  run: echo a`,
      ),
    );

    expect(said(findings)).toStrictEqual([]);
  }).pipe(services.runPromise),
);

test.each([
  { expression: "secrets.TOKEN", message: refused("secrets") },
  { expression: "needs.build.result", message: refused("needs") },
  { expression: "vars.A", message: refused("vars") },
  {
    expression: "always()",
    message:
      'calling function "always" is not allowed here. "always" is only available in "runs.steps.if". see https://docs.github.com/en/actions/learn-github-actions/contexts#context-availability for more details',
  },
  {
    expression: "steps.after.outputs.a",
    message: 'property "after" is not defined in object type {}',
  },
])("does not let an expression in action.yml read $expression", ({ expression, message }) =>
  Effect.gen(function* refuses() {
    const findings = yield* found(
      ACTION,
      inAction(
        `- shell: bash\n  env:\n    A: \${{ ${expression} }}\n  run: echo a\n- id: after\n  shell: bash\n  run: echo b`,
      ),
    );

    expect(said(findings)).toStrictEqual([`actionlint/expression ${message}`]);
  }).pipe(services.runPromise),
);

test("an output of the action that reads a step it does not have is reported", () =>
  Effect.gen(function* reportsTheOutput() {
    const findings = yield* found(
      ACTION,
      `name: Copy
description: Copies
outputs:
  copied:
    description: What was copied
    value: \${{ steps.cpoy.outputs.copied }}
runs:
  using: composite
  steps:
    - id: copy
      shell: bash
      run: echo a
`,
    );

    expect(placed(findings)).toStrictEqual(["6:16 actionlint/expression"]);
  }).pipe(services.runPromise));

test.each([
  {
    mistake: "a script without a shell",
    steps: "- run: echo a",
    findings: [
      '10:7 "shell" section is missing in step to run shell command. composite actions have no default shell',
    ],
  },
  {
    mistake: "a time limit, which only the steps of a job have",
    steps: "- shell: bash\n  run: echo a\n  timeout-minutes: 3",
    findings: [
      '12:7 unexpected key "timeout-minutes" for step to run shell command. expected one of "continue-on-error", "env", "id", "if", "name", "run", "shell", "working-directory"',
    ],
  },
  {
    mistake: "an ID that another step has",
    steps: "- id: a\n  shell: bash\n  run: echo a\n- id: A\n  shell: bash\n  run: echo b",
    findings: [
      '13:11 step ID "A" duplicates. previously defined at line:10,col:11. step ID must be unique within a composite action. note that step ID is case insensitive',
    ],
  },
])(
  "reports $mistake with its place, because a composite action cannot run it",
  ({ steps, findings }) =>
    Effect.gen(function* reportsTheStep() {
      const reported = yield* found(ACTION, inAction(steps));

      expect(
        pipe(
          reported,
          Arr.map(
            ({ line, column, message }) =>
              `${String(line)}:${String(column)} ${Str.replace(DOCS, "")(message)}`,
          ),
        ),
      ).toStrictEqual(findings);
    }).pipe(services.runPromise),
);

test.each([
  {
    kind: "a composite action without steps",
    text: "name: Copy\ndescription: Copies\nruns:\n  using: composite\n  steps: []\n",
  },
  {
    kind: "a JavaScript action",
    text: "name: Copy\ndescription: Copies\nruns:\n  using: node24\n  main: index.js\n",
  },
  {
    kind: "a Docker action",
    text: "name: Copy\ndescription: Copies\nruns:\n  using: docker\n  image: Dockerfile\n",
  },
])("$kind has no finding", ({ text }) =>
  Effect.gen(function* reportsNothing() {
    const findings = yield* found(ACTION, text);

    expect(said(findings)).toStrictEqual([]);
  }).pipe(services.runPromise),
);

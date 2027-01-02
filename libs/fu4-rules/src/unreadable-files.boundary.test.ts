import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import type { Fu4Config } from "@r_masseater/fu4-rule-kit/engine";
import { withoutDocs } from "@r_masseater/fu4-upstream-cases/actionlint-output";
import { includesAny } from "@r_masseater/quinvaro";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { recommended, zizmor } from "./configs.ts";

/** @hime5 fu4-rules.test.unreadable-files.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.unreadable-files.path-by-kind */
const PATHS = {
  workflow: ".github/workflows/ci.yml",
  action: ".github/actions/greet/action.yml",
  dependabot: ".github/dependabot.yml",
  "pre-commit": ".pre-commit-config.yaml",
  "pre-commit hooks": ".pre-commit-hooks.yaml",
} as const;

const found = Effect.fn(function* found(
  file: { readonly kind: keyof typeof PATHS; readonly text: string },
  config: Fu4Config,
) {
  const findings = yield* lintFiles(fu4(), {
    files: { [PATHS[file.kind]]: file.text },
    settings: config,
  });
  return pipe(
    findings,
    Arr.map(
      ({ rule, line, column, message }) =>
        `${String(line)}:${String(column)} ${rule} ${withoutDocs(message)}`,
    ),
  );
});

const unread = (at: string, reason: string): string =>
  `${at} actionlint/syntax-check the zizmor audits cannot read this file: ${reason}`;

const updating = (update: string): string => `version: 2\nupdates:\n  - ${update}\n`;

/** @hime5 fu4-rules.test.unreadable-files.weekly */
const WEEKLY = "schedule: { interval: weekly }";

/** @hime5 fu4-rules.test.unreadable-files.ecosystems */
const ECOSYSTEMS =
  '"apm", "bazel", "bun", "bundler", "cargo", "composer", "conda", "deno", "devcontainers", "docker", "docker-compose", "dotnet-sdk", "helm", "julia", "elm", "gitsubmodule", "github-actions", "gomod", "gradle", "maven", "mix", "nix", "npm", "nuget", "opentofu", "pip", "pre-commit", "pub", "rust-toolchain", "sbt", "swift", "terraform", "uv", "vcpkg"';

const composite = (steps: string): string =>
  `name: Greet\ndescription: Greets\nruns:\n  using: composite\n  steps:\n    - ${steps}\n`;

const workflow = (step: string): string =>
  `on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - ${step}\n`;

/** @hime5 fu4-rules.test.unreadable-files.unreadable */
const UNREADABLE = [
  {
    wrong: "an unknown package ecosystem",
    kind: "dependabot",
    text: updating(`package-ecosystem: npmm\n    directory: /\n    ${WEEKLY}`),
    at: "3:24",
    reason: `"npmm" is not one of ${ECOSYSTEMS}`,
  },
  {
    wrong: "a key written twice",
    kind: "action",
    text: `description: Greets\n${composite("run: echo a\n      shell: bash")}`,
    at: "3:1",
    reason: 'key "description" is duplicated. previously defined at line:1,col:1',
  },
  {
    wrong: "an action that says nothing about how it runs",
    kind: "action",
    text: "name: Greet\nruns:\n  using: node24\n",
    at: "3:3",
    reason: '"main", "steps" or "image" is missing',
  },
  {
    wrong: "a reference without a version",
    kind: "action",
    text: composite("uses: actions/checkout"),
    at: "6:13",
    reason: "malformed `uses` ref: missing `@<ref>` in actions/checkout",
  },
  {
    wrong: "updates that are not a list",
    kind: "dependabot",
    text: "version: 2\nupdates:\n  package-ecosystem: npm\n",
    at: "3:3",
    reason: "expected a sequence, but found a mapping",
  },
  {
    wrong: "an image that is not a string",
    kind: "action",
    text: "name: Greet\nruns:\n  using: docker\n  image: [a]\n",
    at: "4:10",
    reason: "expected a string, but found a sequence",
  },
  {
    wrong: "a flag that is not a boolean",
    kind: "action",
    text: `inputs:\n  name:\n    required: 1\n${composite("run: echo a\n      shell: bash")}`,
    at: "3:15",
    reason: "expected a boolean, but found a number",
  },
  {
    wrong: "a condition that is a list",
    kind: "action",
    text: "name: Greet\nruns:\n  using: node24\n  main: a.js\n  post: b.js\n  post-if: [a]\n",
    at: "6:12",
    reason: "expected a boolean, a number or a string, but found a sequence",
  },
  {
    wrong: "a key that is not a string",
    kind: "action",
    text: "1: a\n",
    at: "1:1",
    reason: "expected a string, but found a number",
  },
  {
    wrong: "an update without a directory",
    kind: "dependabot",
    text: updating(`package-ecosystem: npm\n    ${WEEKLY}`),
    at: "3:5",
    reason: '"directory" or "directories" is missing',
  },
  {
    wrong: "a cron schedule without the cron",
    kind: "dependabot",
    text: updating("package-ecosystem: npm\n    directory: /\n    schedule: { interval: cron }"),
    at: "5:15",
    reason: '"cronjob" is needed with the interval "cron", and only with it',
  },
  {
    wrong: "a group across ecosystems without patterns",
    kind: "dependabot",
    text: updating(
      `package-ecosystem: npm\n    directory: /\n    ${WEEKLY}\n    multi-ecosystem-group: a`,
    ),
    at: "3:5",
    reason:
      '"multi-ecosystem-group" needs "patterns", and does not go with "milestone", "target-branch", "commit-message" or "pull-request-branch-name"',
  },
  {
    wrong: "a negative limit",
    kind: "dependabot",
    text: updating(
      `package-ecosystem: npm\n    directory: /\n    ${WEEKLY}\n    open-pull-requests-limit: -1`,
    ),
    at: "6:31",
    reason: '"-1" is not a whole number of 0 or more',
  },
  {
    wrong: "a setting that no audit uses, written without a value",
    kind: "dependabot",
    text: updating(`package-ecosystem: npm\n    directory: /\n    ${WEEKLY}\n    vendor:`),
    at: "6:12",
    reason: "expected a boolean, but found null",
  },
  {
    wrong: "a version that is not a number",
    kind: "dependabot",
    text: "version: two\nupdates: []\n",
    at: "1:10",
    reason: '"two" is not a whole number of 0 or more',
  },
  {
    wrong: "an empty file",
    kind: "dependabot",
    text: "",
    at: "1:1",
    reason: "the file is empty",
  },
  {
    wrong: "a file with only a comment",
    kind: "action",
    text: "# nothing yet\n",
    at: "1:1",
    reason: "the file is empty",
  },
  {
    wrong: "a list of nothing",
    kind: "pre-commit",
    text: "repos: []\n",
    at: "1:8",
    reason: "expected at least one item, but found none",
  },
  {
    wrong: "a repository without a revision",
    kind: "pre-commit",
    text: "repos:\n  - repo: https://github.com/a/b\n    hooks:\n      - id: c\n",
    at: "2:5",
    reason: '"rev" is missing',
  },
  {
    wrong: "a hook without a language",
    kind: "pre-commit hooks",
    text: "- id: a\n  name: a\n  entry: a\n",
    at: "1:3",
    reason: '"language" is missing',
  },
  {
    wrong: "a workflow that only the audits cannot read",
    kind: "workflow",
    text: `concurrency:\n  group: 1\n${workflow("run: echo a")}`,
    at: "2:10",
    reason: "expected a string, but found a number",
  },
] as const;

test.each(UNREADABLE)(
  "$kind: $wrong is reported once, with the reason",
  ({ kind, text, at, reason }) =>
    Effect.gen(function* reportsTheReason() {
      const findings = yield* found({ kind, text }, zizmor());

      expect(findings).toStrictEqual([unread(at, reason)]);
    }).pipe(services.runPromise),
);

test.each([
  {
    wrong: "a script without a shell next to a dangerous expression",
    text: composite(`run: echo \${{ github.event.pull_request.title }}`),
    finding:
      '6:7 actionlint/syntax-check "shell" section is missing in step to run shell command. composite actions have no default shell',
  },
  {
    wrong: "a step that neither uses nor runs",
    text: composite("name: a"),
    finding:
      '6:7 actionlint/syntax-check step must run script with "run" section or run action with "uses" section',
  },
  {
    wrong: "steps that are not a list",
    text: "name: Greet\nruns:\n  using: composite\n  steps:\n    run: echo a\n",
    finding:
      '5:5 actionlint/syntax-check "steps" section must be sequence node but got mapping node with "!!map" tag',
  },
])("action: $wrong is reported once, at the step", ({ text, finding }) =>
  Effect.gen(function* reportsTheStep() {
    const findings = yield* found({ kind: "action", text }, zizmor());

    expect(findings).toStrictEqual([finding]);
  }).pipe(services.runPromise),
);

test.each([{ kind: "workflow" }, { kind: "action" }, { kind: "dependabot" }] as const)(
  "a $kind file that is not YAML gives only the reason of the YAML reader",
  ({ kind }) =>
    Effect.gen(function* reportsTheYaml() {
      const findings = yield* found({ kind, text: "a: b: c\n" }, recommended());

      expect(findings).toStrictEqual([
        "1:4 actionlint/syntax-check could not parse as YAML: mapping values are not allowed in this context",
      ]);
    }).pipe(services.runPromise),
);

test("a workflow that the syntax check already explains gets no second reason", () =>
  Effect.gen(function* explainsOnce() {
    const findings = yield* found(
      { kind: "workflow", text: "on: push\njobs:\n  test:\n    steps:\n      - run: echo a\n" },
      recommended(),
    );

    const reasons = pipe(findings, Arr.filter(includesAny(["cannot read", "missing"])));

    expect(reasons).toStrictEqual([
      '3:3 actionlint/syntax-check "runs-on" section is missing in job "test"',
    ]);
  }).pipe(services.runPromise));

test.each([
  {
    kind: "action",
    text: composite("run: echo a\n      shell: bash"),
  },
  {
    kind: "dependabot",
    text: updating(
      `package-ecosystem: npm\n    directory: /\n    ${WEEKLY}\n    cooldown: { default-days: 7 }`,
    ),
  },
  {
    kind: "pre-commit",
    text: "repos:\n  - repo: local\n    hooks: []\n",
  },
  {
    kind: "pre-commit hooks",
    text: "- id: a\n  name: a\n  entry: a\n  language: python\n",
  },
] as const)("a correct $kind file has no finding", ({ kind, text }) =>
  Effect.gen(function* reportsNothing() {
    const findings = yield* found({ kind, text }, recommended());

    expect(findings).toStrictEqual([]);
  }).pipe(services.runPromise),
);

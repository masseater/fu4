import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, ManagedRuntime, Option, String as Str, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmor } from "./configs.ts";

/** @hime5 fu4-rules.test.zizmor-fixes.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.zizmor-fixes.start */
const START = 0;

/** @hime5 fu4-rules.test.zizmor-fixes.workflow */
const WORKFLOW = ".github/workflows/ci.yml";

/** @hime5 fu4-rules.test.zizmor-fixes.dependabot */
const DEPENDABOT = ".github/dependabot.yml";

/** @hime5 fu4-rules.test.zizmor-fixes.given */
interface Given {
  readonly path: string;
  readonly rule: string;
  readonly before: string;
}

const lintedBy =
  (rule: string) =>
  (path: string, text: string): ReturnType<typeof lintFiles> =>
    lintFiles(fu4(), {
      files: { [path]: text },
      settings: {
        ...zizmor(),
        rules: { [rule]: "error" },
      },
    }).pipe(Effect.map(Arr.filter((found) => found.rule === rule)));

const syntaxOf = lintedBy("actionlint/syntax-check");

const fixed = Effect.fn(function* fixed({ path, rule, before }: Given) {
  const audited = lintedBy(`zizmor/${rule}`);
  const found = yield* audited(path, before);
  let text = before;
  for (const { start, end, text: written } of pipe(
    found,
    Arr.flatMap(({ fix }) => Option.toArray(Option.fromNullishOr(fix))),
    Arr.reverse,
  )) {
    text = `${Str.slice(START, start)(text)}${written}${Str.slice(end)(text)}`;
  }
  const left = yield* audited(path, text);
  const broken = yield* syntaxOf(path, text);
  return { found: found.length, left: [...left, ...broken], text };
});

test.each([
  {
    rule: "bot-conditions",
    path: WORKFLOW,
    before:
      "on: pull_request_target\njobs:\n  a:\n    if: github.actor != 'me' && github.actor == 'dependabot[bot]'\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n",
    after:
      "on: pull_request_target\njobs:\n  a:\n    if: github.actor != 'me' && github.event.pull_request.user.login == 'dependabot[bot]'\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n",
  },
  {
    rule: "bot-conditions",
    path: WORKFLOW,
    before: `on: issues
jobs:
  a:
    if: \${{ github.actor_id == 49699333 }}
    runs-on: ubuntu-latest
    steps:
      - run: echo
`,
    after: `on: issues
jobs:
  a:
    if: \${{ github.event.issue.user.id == 49699333 }}
    runs-on: ubuntu-latest
    steps:
      - run: echo
`,
  },
  {
    rule: "unsound-condition",
    path: WORKFLOW,
    before: `on: push
jobs:
  a:
    if: |\r
      \${{ github.ref == 'a' }}\r
    runs-on: ubuntu-latest
    steps:
      - run: echo
`,
    after: `on: push
jobs:
  a:
    if: |-\r
      \${{ github.ref == 'a' }}\r
    runs-on: ubuntu-latest
    steps:
      - run: echo
`,
  },
  {
    rule: "unsound-condition",
    path: WORKFLOW,
    before: `on: push
jobs:
  build:
    runs-on: ubuntu-latest
    if: !!str |
      \${{
        true
      }}
    steps:
      - run: echo hi
`,
    after: `on: push
jobs:
  build:
    runs-on: ubuntu-latest
    if: !!str |-
      \${{
        true
      }}
    steps:
      - run: echo hi
`,
  },
  {
    rule: "cache-poisoning",
    path: WORKFLOW,
    before:
      "on: pull_request_target\ncache-mode: 'write' # why\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n",
    after:
      "on: pull_request_target\ncache-mode: 'none' # why\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n",
  },
  {
    rule: "obfuscation",
    path: WORKFLOW,
    before: `on: push
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/cache//./save/@v5 # v5
      - run: echo \${{ format('{0}', 'x') }} \${{ github.ref == format('{0}', 'y') && !false }}
`,
    after: `on: push
jobs:
  a:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/cache/save@v5 # v5
      - run: echo x \${{ github.ref == 'y' && true }}
`,
  },
  {
    rule: "dependabot-cooldown",
    path: DEPENDABOT,
    before:
      "version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /\n    schedule:\n      interval: daily # soon\n\n  - package-ecosystem: npm\n    directory: /b\n    schedule: { interval: daily }\n    cooldown:\n      semver-major-days: 1\n",
    after:
      "version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /\n    schedule:\n      interval: daily # soon\n    cooldown:\n      default-days: 7\n\n  - package-ecosystem: npm\n    directory: /b\n    schedule: { interval: daily }\n    cooldown:\n      semver-major-days: 7\n      default-days: 7\n",
  },
  {
    rule: "dependabot-cooldown",
    path: DEPENDABOT,
    before:
      "version: 2\nupdates:\n  - { package-ecosystem: npm, directory: /, schedule: { interval: daily } }\n  - package-ecosystem: npm\n    directory: /b\n    schedule: { interval: daily }\n    cooldown: { semver-major-days: 14 }\n",
    after:
      "version: 2\nupdates:\n  - { package-ecosystem: npm, directory: /, schedule: { interval: daily }, cooldown: { default-days: 7 } }\n  - package-ecosystem: npm\n    directory: /b\n    schedule: { interval: daily }\n    cooldown: { semver-major-days: 14, default-days: 7 }\n",
  },
])("$rule writes the fix that zizmor calls safe", ({ after, ...given }) =>
  Effect.gen(function* fixes() {
    const { found, left, text } = yield* fixed(given);

    expect(text).toBe(after);
    expect(found).toBeGreaterThan(START);
    expect(left).toStrictEqual([]);
  }).pipe(services.runPromise),
);

test("offers no fix that would write a key twice", () =>
  Effect.gen(function* unwritten() {
    const before =
      "version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /\n    schedule: { interval: daily }\n    cooldown:\n";
    const { found, left, text } = yield* fixed({
      path: DEPENDABOT,
      rule: "dependabot-cooldown",
      before,
    });

    expect(text).toBe(before);
    expect(found).toBeGreaterThan(START);
    expect(left).toHaveLength(found);
  }).pipe(services.runPromise));

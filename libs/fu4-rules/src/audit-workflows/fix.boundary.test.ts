import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { lintText } from "@r_masseater/fu4";
import { Array as Arr, Effect, ManagedRuntime, Option, String as Str, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmorPlugin } from "./index.ts";

/** @hime5 fu4-rules.test.fix.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.fix.start */
const START = 0;

/** @hime5 fu4-rules.test.fix.workflow */
const WORKFLOW = ".github/workflows/ci.yml";

/** @hime5 fu4-rules.test.fix.dependabot */
const DEPENDABOT = ".github/dependabot.yml";

/** @hime5 fu4-rules.test.fix.given */
interface Given {
  readonly path: string;
  readonly rule: string;
  readonly before: string;
}

const lintedBy = ({ path, rule }: Given, text: string): ReturnType<typeof lintText> =>
  lintText({
    root: process.cwd(),
    path,
    text,
    config: {
      plugins: { zizmor: zizmorPlugin },
      rules: { [`zizmor/${rule}`]: "error" },
    },
  }).pipe(Effect.map(Arr.filter((found) => found.rule === `zizmor/${rule}`)));

const fixed = Effect.fn(function* fixed(given: Given) {
  const found = yield* lintedBy(given, given.before);
  let text = given.before;
  for (const { range, text: written } of pipe(
    found,
    Arr.flatMap(({ fix }) => Option.toArray(Option.fromNullishOr(fix))),
    Arr.reverse,
  )) {
    const [start, end] = range;
    text = `${Str.slice(START, start)(text)}${written}${Str.slice(end)(text)}`;
  }
  const left = yield* lintedBy(given, text);
  return { found: found.length, left: left.length, text };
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
])("$rule writes the fix that zizmor calls safe", ({ after, ...given }) =>
  Effect.gen(function* fixes() {
    const { found, left, text } = yield* fixed(given);

    expect(text).toBe(after);
    expect(found).toBeGreaterThan(START);
    expect(left).toBe(START);
  }).pipe(services.runPromise),
);

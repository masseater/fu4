import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { testRepository } from "@r_masseater/vpa-lintframe/testing";
import { checkTool } from "@r_masseater/vpa/run";
import { Array as Arr, Effect, ManagedRuntime, String as Str, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

/** @hime5 fu4-rules.test.same-findings.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.same-findings.linted-before */
const LINTED_BEFORE = ".github/workflows/a.yml";

/** @hime5 fu4-rules.test.same-findings.linted-alone */
const LINTED_ALONE = ".github/workflows/b.yml";

/** @hime5 fu4-rules.test.same-findings.caller */
const CALLER = `name: caller
on: push
permissions: {}
jobs:
  call:
    name: call
    uses: ./.github/workflows/missing.yml
  use:
    name: use
    runs-on: ubuntu-latest
    steps:
      - uses: ./actions/broken
`;

/** @hime5 fu4-rules.test.same-findings.configs */
const CONFIGS = new URL("./configs.ts", import.meta.url).href;

/** @hime5 fu4-rules.test.same-findings.config */
const CONFIG = `import { recommended } from "${CONFIGS}";

export default { fu4: { extends: [recommended()] } };
`;

/** @hime5 fu4-rules.test.same-findings.reported */
const REPORTED = ["could not read reusable workflow", 'is required in "runs"'];

/** @hime5 fu4-rules.test.same-findings.files */
const FILES = {
  [LINTED_BEFORE]: CALLER,
  [LINTED_ALONE]: CALLER,
  "actions/broken/action.yml": "name: broken\ndescription: broken\nruns:\n  using: node24\n",
};

const isReported = (message: string): boolean =>
  pipe(
    REPORTED,
    Arr.some((part) => Str.includes(part)(message)),
  );

test("reports for a file what a check of that file alone reports", () =>
  Effect.gen(function* narrowed() {
    const { root } = yield* testRepository(fu4(), { ...FILES, "vite.config.ts": CONFIG });
    const { findings: whole } = yield* checkTool(fu4(), root);
    const { findings: alone } = yield* checkTool(fu4(), root, [LINTED_ALONE]);

    expect(
      pipe(
        whole,
        Arr.filter(({ file }) => file === LINTED_ALONE),
      ),
    ).toStrictEqual(alone);
    expect(
      pipe(
        alone,
        Arr.map(({ message }) => message),
        Arr.filter(isReported),
      ),
    ).toHaveLength(REPORTED.length);
  }).pipe(Effect.scoped, services.runPromise));

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { checkTool } from "@r_masseater/vpa/run";
import {
  Array as Arr,
  Effect,
  FileSystem,
  ManagedRuntime,
  Path,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, expect, test } from "vite-plus/test";

/** @hime5 fu4-rules.test.same-findings.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.same-findings.first */
const FIRST = ".github/workflows/a.yml";

/** @hime5 fu4-rules.test.same-findings.second */
const SECOND = ".github/workflows/b.yml";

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
  [FIRST]: CALLER,
  [SECOND]: CALLER,
  "actions/broken/action.yml": "name: broken\ndescription: broken\nruns:\n  using: node24\n",
};

const isReported = (message: string): boolean =>
  pipe(
    REPORTED,
    Arr.some((part) => Str.includes(part)(message)),
  );

const written = Effect.fn(function* written(root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  for (const [name, text] of Rec.toEntries(FILES)) {
    const file = path.join(root, name);
    yield* fileSystem.makeDirectory(path.dirname(file), { recursive: true });
    yield* fileSystem.writeFileString(file, text);
  }
  yield* fileSystem.writeFileString(path.join(root, "vite.config.ts"), CONFIG);
});

const repositoryOf = Effect.fn(function* repositoryOf() {
  const fileSystem = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* fileSystem.makeTempDirectoryScoped({ prefix: "fu4-same-findings-" });
  yield* written(root);
  yield* spawner.exitCode(ChildProcess.make("git", ["init", "-q"], { cwd: root }));
  return root;
});

test("reports for a file what a check of that file alone reports", () =>
  Effect.gen(function* narrowed() {
    const root = yield* repositoryOf();
    const { findings: whole } = yield* checkTool(fu4(), root);
    const { findings: alone } = yield* checkTool(fu4(), root, [SECOND]);

    expect(
      pipe(
        whole,
        Arr.filter(({ file }) => file === SECOND),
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

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { actionlintPlugin } from "@r_masseater/fu4-actionlint-rules/plugin";
import {
  actionlintConfig,
  asActionlintWrites,
  isFrom,
  outputVerdict,
  withoutLabelHint,
} from "@r_masseater/fu4-upstream-cases/actionlint-output";
import type {
  ActionlintConfig,
  OutputOutcome,
} from "@r_masseater/fu4-upstream-cases/actionlint-output";
import { fixtureText, knownIds } from "@r_masseater/fu4-upstream-cases/cases";
import { testRepository } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  Effect,
  FileSystem,
  ManagedRuntime,
  Option,
  Path,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";
import { UNREAD_BY_ZIZMOR } from "./messages.test.fixture.ts";

type Fu4Config = ReturnType<typeof fu4>["settings"]["Type"];

type Repository = Effect.Success<ReturnType<typeof testRepository<Fu4Config>>>;

/** @hime5 fu4-rules.test.actionlint-projects.fixtures */
const FIXTURES = "fixtures/actionlint";

/** @hime5 fu4-rules.test.actionlint-projects.ported */
const PORTED = Rec.keys(actionlintPlugin.rules);

/** @hime5 fu4-rules.test.actionlint-projects.diagnostic */
type Diagnostic = Effect.Success<ReturnType<Repository["lint"]>>[number];

const expectedOf = (text: string): readonly string[] =>
  pipe(Str.split("\n")(withoutLabelHint(text)), Arr.filter(isFrom(PORTED)));

/** @hime5 fu4-rules.test.actionlint-projects.projects */
const PROJECTS = `${FIXTURES}/projects`;

/** @hime5 fu4-rules.test.actionlint-projects.known */
const KNOWN = "fixtures/actionlint-known-failures.txt";

/** @hime5 fu4-rules.test.actionlint-projects.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.actionlint-projects.not-project-pattern */
const NOT_PROJECT_EXTENSIONS = [".out", ".md"] as const;

/** @hime5 fu4-rules.test.actionlint-projects.config-file */
const CONFIG = "actionlint.yaml";

/** @hime5 fu4-rules.test.actionlint-projects.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 fu4-rules.test.actionlint-projects.workflow */
const WORKFLOW = ".github/workflows/test.yaml";

const shown =
  (file: string, root: string, name: string) =>
  (diagnostic: Diagnostic): string => {
    const message = Str.replaceAll(
      root,
      `testdata/projects/${name}`,
    )(asActionlintWrites(diagnostic));
    return `${file}:${diagnostic.line}:${diagnostic.column}: ${message}`;
  };

/** @hime5 fu4-rules.test.actionlint-projects.checked-project */
interface CheckedProject extends Repository {
  readonly name: string;
  readonly project: ActionlintConfig;
}

const lintFile = Effect.fn(function* lintFile(
  { root, write, lint, name, project }: CheckedProject,
  file: string,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, file));
  yield* write({ [WORKFLOW]: text });
  const found = yield* lint({ ...actionlint(), settings: { actionlint: project.settings } }, [
    WORKFLOW,
  ]);
  return pipe(
    found,
    Arr.filter(
      ({ message }) =>
        !Str.startsWith(UNREAD_BY_ZIZMOR)(message) && !project.ignored(file, message),
    ),
    Arr.map(shown(file, root, name)),
  );
});

const configIn = Effect.fn(function* configIn(dir: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(dir, CONFIG);
  const exists = yield* fileSystem.exists(file);
  if (!exists) {
    return actionlintConfig(Option.none());
  }
  const text = yield* fileSystem.readFileString(file);
  return actionlintConfig(Option.some(text));
});

const workflowsIn = Effect.fn(function* workflowsIn(dir: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(path.join(dir, "workflows"), { recursive: true });
  const sorted = Arr.sort(
    pipe(
      entries,
      Arr.filter((entry) => Str.endsWith(".yml")(entry) || Str.endsWith(".yaml")(entry)),
    ),
    Str.Order,
  );
  return pipe(
    sorted,
    Arr.map((entry) => `workflows/${entry}`),
  );
});

const compare = Effect.fn(function* compare(root: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dir = path.join(root, name);
  const project = yield* configIn(dir);
  const files = yield* workflowsIn(dir);
  const repository = yield* testRepository(fu4(), {});
  yield* fileSystem.copy(dir, repository.root);
  const have = yield* Effect.forEach(
    files,
    (file) => lintFile({ ...repository, name, project }, file),
    SEQUENTIAL,
  );
  const expected = yield* fixtureText(import.meta.url, `${PROJECTS}/${name}.out`);
  return {
    id: `projects/${name}`,
    want: expectedOf(expected),
    have: Arr.flatten(have),
  } satisfies OutputOutcome;
}, Effect.scoped);

test("matches actionlint on its project fixtures", () =>
  Effect.gen(function* projects() {
    const fileSystem = yield* FileSystem.FileSystem;
    const root = new URL(PROJECTS, import.meta.url).pathname;
    const entries = yield* fileSystem.readDirectory(root);
    const names = Arr.sort(
      pipe(
        entries,
        Arr.filter(
          (entry) =>
            !pipe(
              NOT_PROJECT_EXTENSIONS,
              Arr.some((ext) => Str.endsWith(ext)(entry)),
            ),
        ),
      ),
      Str.Order,
    );
    const outcomes = yield* Effect.forEach(names, (name) => compare(root, name), SEQUENTIAL);
    const known = yield* fixtureText(import.meta.url, KNOWN);

    expect(outputVerdict(knownIds(known))(outcomes)).toStrictEqual({
      unexpected: [],
      fixed: [],
    });
  }).pipe(services.runPromise));

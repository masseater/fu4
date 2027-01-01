import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { actionlintPlugin } from "@r_masseater/fu4-actionlint-rules/plugin";
import {
  asActionlintWrites,
  isFrom,
  outputVerdict,
  withoutLabelHint,
} from "@r_masseater/fu4-upstream-cases/actionlint-output";
import type { OutputOutcome } from "@r_masseater/fu4-upstream-cases/actionlint-output";
import { testRepository } from "@r_masseater/vpa-lintframe/testing";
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
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";
import { DOCS, UNREAD_BY_ZIZMOR } from "./messages.test.fixture.ts";

type Repository = Effect.Success<ReturnType<typeof testRepository<ReturnType<typeof actionlint>>>>;

/** @hime5 fu4-rules.test.actionlint-conformance.diagnostic */
type Diagnostic = Effect.Success<ReturnType<Repository["lint"]>>[number];

/** @hime5 fu4-rules.test.actionlint-conformance.fixtures */
const FIXTURES = "fixtures/actionlint";

/** @hime5 fu4-rules.test.actionlint-conformance.prefix */
const PREFIX = "actionlint/";

/** @hime5 fu4-rules.test.actionlint-conformance.ported */
const PORTED = Rec.keys(actionlintPlugin.rules);

/** @hime5 fu4-rules.test.actionlint-conformance.outcome */
interface Outcome extends OutputOutcome {
  readonly unread: readonly Diagnostic[];
}

/** @hime5 fu4-rules.test.actionlint-conformance.placed-in-script */
const PLACED_IN_SCRIPT = ["shellcheck", "deprecated-commands"];

/** @hime5 fu4-rules.test.actionlint-conformance.position */
const POSITION = /^(?<file>\/?test\\?\.yaml):\d+:\d+:/u;

const withoutScriptPosition = (line: string): string => {
  if (isFrom(PLACED_IN_SCRIPT)(line)) {
    return Str.replace(POSITION, "$<file>:")(line);
  }
  return line;
};

const expectedOf = (text: string): readonly string[] =>
  pipe(
    Str.split("\n")(withoutLabelHint(text)),
    Arr.filter(isFrom(PORTED)),
    Arr.map(withoutScriptPosition),
  );

/** @hime5 fu4-rules.test.actionlint-conformance.known */
const KNOWN = "fixtures/actionlint-known-failures.txt";

/** @hime5 fu4-rules.test.actionlint-conformance.newer-than-actionlint */
const NEWER_THAN_ACTIONLINT = [
  ['one of "cache-mode", ', "one of "],
  ['one of "cancel-timeout-minutes", ', "one of "],
  ['one of "background", ', "one of "],
  ['one of "command", "credentials", "entrypoint", ', 'one of "credentials", '],
  ['"cancel-in-progress", "group", "queue"', '"cancel-in-progress", "group"'],
  ['"defaults", "description", "env", "jobs"', '"defaults", "env", "jobs"'],
  ['"description", "options", "required", "type"', '"description", "required"'],
  ['"names", "types", "versions"', '"names", "versions"'],
] as const;

const withoutNewerKeys = (message: string): string =>
  Arr.reduce(NEWER_THAN_ACTIONLINT, message, (rest, [ours, theirs]) =>
    Str.replaceAll(ours, theirs)(rest),
  );

/** @hime5 fu4-rules.test.actionlint-conformance.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.actionlint-conformance.skipped */
const SKIPPED = "pyflakes";

/** @hime5 fu4-rules.test.actionlint-conformance.groups */
const GROUPS = ["err", "examples", "ok"];

/** @hime5 fu4-rules.test.actionlint-conformance.passing */
const PASSING = "ok";

/** @hime5 fu4-rules.test.actionlint-conformance.shellcheck */
const SHELLCHECK = "shellcheck";

/** @hime5 fu4-rules.test.actionlint-conformance.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 fu4-rules.test.actionlint-conformance.here */
const here = Effect.gen(function* here() {
  const path = yield* Path.Path;
  const file = yield* path.fromFileUrl(new URL(import.meta.url));
  return path.dirname(file);
});

const readIn = Effect.fn(function* readIn(dir: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  return yield* fileSystem.readFileString(path.join(dir, name));
});

const shown = (diagnostic: Diagnostic): string =>
  `test.yaml:${diagnostic.line}:${diagnostic.column}: ${withoutNewerKeys(asActionlintWrites(Str.replace(DOCS, "")(diagnostic.message)))} [${Str.replace(PREFIX, "")(diagnostic.rule)}]`;

const isUnread = ({ message }: Diagnostic): boolean => Str.startsWith(UNREAD_BY_ZIZMOR)(message);

const isWorkflow = (name: string): boolean =>
  (Str.endsWith(".yml")(name) || Str.endsWith(".yaml")(name)) && !Str.includes(SKIPPED)(name);

const expectedIn = Effect.fn(function* expectedIn(dir: string, group: string, stem: string) {
  if (group === PASSING) {
    return [];
  }
  const text = yield* readIn(dir, `${stem}.out`);
  return expectedOf(text);
});

/** @hime5 fu4-rules.test.actionlint-conformance.workflow */
const WORKFLOW = ".github/workflows/test.yaml";

/** @hime5 fu4-rules.test.actionlint-conformance.sample */
interface Sample {
  readonly dir: string;
  readonly group: string;
  readonly name: string;
}

const compare = Effect.fn(function* compare(
  { write, lint }: Repository,
  { dir, group, name }: Sample,
) {
  const path = yield* Path.Path;
  const stem = path.basename(name, path.extname(name));
  const text = yield* readIn(dir, name);
  yield* write({ [WORKFLOW]: text });
  const found = yield* lint(actionlint(), [WORKFLOW]);
  const want = yield* expectedIn(dir, group, stem);
  const shellchecked = group === PASSING || Str.includes(SHELLCHECK)(stem);
  const unread = pipe(found, Arr.filter(isUnread));
  const have = pipe(
    found,
    Arr.filter((diagnostic) => !isUnread(diagnostic)),
    Arr.filter((diagnostic) => shellchecked || diagnostic.rule !== `${PREFIX}${SHELLCHECK}`),
    Arr.map(shown),
    Arr.map(withoutScriptPosition),
  );
  return { id: `${group}/${stem}`, want, have, unread } satisfies Outcome;
});

const groupOutcomes = Effect.fn(function* groupOutcomes(root: string, group: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dir = path.join(root, group);
  const entries = yield* fileSystem.readDirectory(dir);
  const names = Arr.sort(pipe(entries, Arr.filter(isWorkflow)), Str.Order);
  const repository = yield* testRepository(fu4(), {});
  yield* fileSystem.copy(dir, repository.root);
  return yield* Effect.forEach(
    names,
    (name) => compare(repository, { dir, group, name }),
    SEQUENTIAL,
  );
}, Effect.scoped);

test("matches actionlint on its workflow fixtures", () =>
  Effect.gen(function* conformance() {
    const path = yield* Path.Path;
    const dir = yield* here;
    const root = path.join(dir, FIXTURES);
    const groups = yield* Effect.forEach(GROUPS, (group) => groupOutcomes(root, group), SEQUENTIAL);
    const known = yield* readIn(dir, KNOWN);
    const verdict = outputVerdict({ rules: PORTED, known })(Arr.flatten(groups));

    expect(verdict).toStrictEqual({ unexpected: [], fixed: [] });
  }).pipe(services.runPromise));

test("reports the samples that actionlint passes but that no audit checks, because zizmor cannot read them", () =>
  Effect.gen(function* unreadByZizmor() {
    const path = yield* Path.Path;
    const dir = yield* here;
    const outcomes = yield* groupOutcomes(path.join(dir, FIXTURES), PASSING);

    expect(
      pipe(
        outcomes,
        Arr.filter(({ unread }) => Arr.isReadonlyArrayNonEmpty(unread)),
        Arr.map(({ id }) => id),
      ),
    ).toStrictEqual([
      "ok/filters_for_specific_events",
      "ok/filters_ignore_for_specific_events",
      "ok/image_version_event_names_only",
      "ok/image_version_event_versions_only",
      "ok/issue-590-expression-at-credentials",
      "ok/workflow_call_job",
      "ok/workflow_dispatch_upper_case_inputs",
    ]);
  }).pipe(services.runPromise));

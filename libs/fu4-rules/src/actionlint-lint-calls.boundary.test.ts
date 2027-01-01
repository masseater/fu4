import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { actionlintPlugin } from "@r_masseater/fu4-actionlint-rules/plugin";
import {
  asActionlintWrites,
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
  Schema,
  String as Str,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";
import { DOCS } from "./messages.test.fixture.ts";

type Repository = Effect.Success<ReturnType<typeof testRepository<ReturnType<typeof actionlint>>>>;

/** @hime5 fu4-rules.test.actionlint-lint-calls.diagnostic */
type Diagnostic = Effect.Success<ReturnType<Repository["lint"]>>[number];

/** @hime5 fu4-rules.test.actionlint-lint-calls.fixtures */
const FIXTURES = "fixtures/actionlint";

/** @hime5 fu4-rules.test.actionlint-lint-calls.prefix */
const PREFIX = "actionlint/";

/** @hime5 fu4-rules.test.actionlint-lint-calls.ported */
const PORTED = Rec.keys(actionlintPlugin.rules);

/** @hime5 fu4-rules.test.actionlint-lint-calls.calls-fixture */
const CALLS = `${FIXTURES}/lint-calls.json`;

/** @hime5 fu4-rules.test.actionlint-lint-calls.known-failures */
const KNOWN = "fixtures/actionlint-lint-calls-known-failures.txt";

/** @hime5 fu4-rules.test.actionlint-lint-calls.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 fu4-rules.test.actionlint-lint-calls.error-schema */
const ErrorSchema = Schema.Struct({
  line: Schema.Int,
  column: Schema.Int,
  message: Schema.String,
  rule: Schema.String,
});

/** @hime5 fu4-rules.test.actionlint-lint-calls.call-schema */
const CallSchema = Schema.Struct({
  id: Schema.String,
  content: Schema.String,
  configVariables: Schema.String.pipe(Schema.Array, Schema.NullOr),
  unsupported: Schema.String,
  errors: Schema.Array(ErrorSchema),
});

type Call = typeof CallSchema.Type;

/** @hime5 fu4-rules.test.actionlint-lint-calls.recorded */
const Recorded = CallSchema.pipe(Schema.Array, Schema.fromJsonString);

/** @hime5 fu4-rules.test.actionlint-lint-calls.here */
const here = Effect.gen(function* here() {
  const path = yield* Path.Path;
  const file = yield* path.fromFileUrl(new URL(import.meta.url));
  return path.dirname(file);
});

const shown = (diagnostic: Diagnostic): string =>
  `${String(diagnostic.line)}:${String(diagnostic.column)}: ${asActionlintWrites(Str.replace(DOCS, "")(diagnostic.message))} [${Str.replace(PREFIX, "")(diagnostic.rule)}]`;

const wantOf = (call: Call): readonly string[] =>
  pipe(
    call.errors,
    Arr.map(
      ({ line, column, message, rule }) =>
        `${String(line)}:${String(column)}: ${withoutLabelHint(message)} [${rule}]`,
    ),
  );

/** @hime5 fu4-rules.test.actionlint-lint-calls.workflow */
const WORKFLOW = ".github/workflows/test.yaml";

const outcomeOf = Effect.fn(function* outcomeOf({ write, lint }: Repository, call: Call) {
  if (Str.isNonEmpty(call.unsupported)) {
    return {
      id: call.id,
      want: wantOf(call),
      have: [`not run: ${call.unsupported}`],
    } satisfies OutputOutcome;
  }
  yield* write({ [WORKFLOW]: call.content });
  const found = yield* lint(actionlint());
  return {
    id: call.id,
    want: wantOf(call),
    have: pipe(found, Arr.map(shown)),
  } satisfies OutputOutcome;
});

/** @hime5 fu4-rules.test.actionlint-lint-calls.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches actionlint on the workflows its Go tests lint outside testdata", () =>
  Effect.gen(function* lintCalls() {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const dir = yield* here;
    const text = yield* fileSystem.readFileString(path.join(dir, CALLS));
    const calls = yield* Schema.decodeEffect(Recorded)(text);
    const repository = yield* testRepository(fu4(), {});
    const outcomes = yield* Effect.forEach(
      calls,
      (call) => outcomeOf(repository, call),
      SEQUENTIAL,
    );
    const known = yield* fileSystem.readFileString(path.join(dir, KNOWN));

    expect(outputVerdict({ rules: PORTED, known })(outcomes)).toStrictEqual({
      unexpected: [],
      fixed: [],
    });
  }).pipe(Effect.scoped, services.runPromise));

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AS_RECORDED, fixtureText, verdictOf } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { Array as Arr, Effect, ManagedRuntime, Schema, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import type { InvalidGlob } from "./scanner.ts";
import { validatePath, validateRef } from "./validate.ts";

/** @hime5 fu4-actionlint-rules.test.actionlint-globs.fixture */
const FIXTURE = "./fixtures/actionlint/globs.json";

/** @hime5 fu4-actionlint-rules.test.actionlint-globs.ref-kind */
const REF = "ref";

/** @hime5 fu4-actionlint-rules.test.actionlint-globs.invalid-schema */
const InvalidSchema = Schema.Struct({ message: Schema.String, column: Schema.Int });

/** @hime5 fu4-actionlint-rules.test.actionlint-globs.glob-schema */
const GlobSchema = Schema.Struct({
  id: Schema.String,
  glob: Schema.Literals(["ref", "path"]),
  pattern: Schema.String,
  errors: Schema.Array(InvalidSchema),
});

type Glob = typeof GlobSchema.Type;

/** @hime5 fu4-actionlint-rules.test.actionlint-globs.recorded */
const Recorded = GlobSchema.pipe(Schema.Array, Schema.fromJsonString);

const keysOf = (errors: readonly InvalidGlob[]): readonly string[] =>
  pipe(
    errors,
    Arr.map(({ message, column }) => `${String(column)}: ${message}`),
  );

const validated = (glob: Glob): readonly InvalidGlob[] => {
  if (glob.glob === REF) {
    return validateRef(glob.pattern);
  }
  return validatePath(glob.pattern);
};

const outcomeOf = (glob: Glob): Outcome => ({
  id: glob.id,
  want: keysOf(glob.errors),
  have: keysOf(validated(glob)),
});

/** @hime5 fu4-actionlint-rules.test.actionlint-globs.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("validates every glob actionlint's tests validate as actionlint does", () =>
  Effect.gen(function* validatesEveryGlob() {
    const text = yield* fixtureText(import.meta.url, FIXTURE);
    const globs = yield* Schema.decodeEffect(Recorded)(text);
    const outcomes = pipe(globs, Arr.map(outcomeOf));

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

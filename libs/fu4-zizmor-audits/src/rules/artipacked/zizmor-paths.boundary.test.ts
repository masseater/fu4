import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AS_RECORDED, verdictOf, zizmorUnits } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { Array as Arr, Effect, ManagedRuntime, Schema, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { splitPatterns } from "./steps.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-paths.split-case */
const SplitCase = Schema.Struct({
  id: Schema.String,
  input: Schema.String,
  output: Schema.Array(Schema.String),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-paths.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    splitPatterns: Schema.Array(SplitCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

type Case<Kind extends keyof Units> = Units[Kind][number];

const split = (found: Case<"splitPatterns">): Outcome => ({
  id: found.id,
  want: found.output,
  have: splitPatterns(found.input),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-paths.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for upload path patterns", () =>
  Effect.gen(function* matchesZizmorPaths() {
    const units = yield* recorded;
    const outcomes = pipe(units.splitPatterns, Arr.map(split));

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

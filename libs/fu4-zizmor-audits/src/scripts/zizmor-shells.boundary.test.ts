import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AS_RECORDED, verdictOf, zizmorUnits } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { Array as Arr, Effect, ManagedRuntime, Schema, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { normalizeShell } from "./index.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-shells.id */
const id = Schema.String;

/** @hime5 fu4-zizmor-audits.test.zizmor-shells.shell-case */
const ShellCase = Schema.Struct({ id, input: Schema.String, output: Schema.String });

/** @hime5 fu4-zizmor-audits.test.zizmor-shells.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    normalizeShell: Schema.Array(ShellCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

type Case<Kind extends keyof Units> = Units[Kind][number];

const shell = (found: Case<"normalizeShell">): Outcome => ({
  id: found.id,
  want: found.output,
  have: normalizeShell(found.input),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-shells.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for the names of shells", () =>
  Effect.gen(function* matchesZizmorShells() {
    const units = yield* recorded;
    const outcomes = pipe(units.normalizeShell, Arr.map(shell));

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

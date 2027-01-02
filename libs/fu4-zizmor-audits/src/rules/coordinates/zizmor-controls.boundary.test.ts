import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  AS_RECORDED,
  builtFrom,
  verdictOf,
  zizmorUnits,
} from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { inputOf } from "@r_masseater/fu4-zizmor-documents/input";
import { parseUses } from "@r_masseater/fu4-zizmor-documents/uses";
import { Array as Arr, Effect, ManagedRuntime, Schema, Option, Result, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { normalJobsOf, stepView, stepsOf } from "#/views/index.ts";

import { evaluateControl } from "./control.ts";
import { configurable, fixed, usageOf } from "./coordinate.ts";
import { FIELD_ORIGIN, TOGGLE } from "./model.ts";
import type { ControlExpr, Coordinate } from "./model.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.id */
const id = Schema.String;

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.version-schema */
const VersionSchema = Schema.Struct({
  raw: Schema.String,
  major: Schema.Int,
  minor: Schema.Int,
  patch: Schema.Int,
});

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.field-type-schema */
const FieldTypeSchema = Schema.Union([
  Schema.Struct({ type: Schema.Literals(["boolean", "free-string"]) }),
  Schema.Struct({ type: Schema.Literal("exact"), items: Schema.Array(Schema.String) }),
]);

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.lazy-control */
type LazyControl = () => Schema.Codec<ControlExpr>;

const allMember = (lazy: LazyControl): Schema.Codec<ControlExpr> =>
  Schema.Struct({ type: Schema.Literal("all"), exprs: Schema.Array(Schema.suspend(lazy)) });

const anyMember = (lazy: LazyControl): Schema.Codec<ControlExpr> =>
  Schema.Struct({ type: Schema.Literal("any"), exprs: Schema.Array(Schema.suspend(lazy)) });

const notMember = (lazy: LazyControl): Schema.Codec<ControlExpr> =>
  Schema.Struct({ type: Schema.Literal("not"), expr: Schema.suspend(lazy) });

const ControlSchema: Schema.Codec<ControlExpr> = Schema.Union([
  Schema.Struct({ type: Schema.Literal("version-less-than"), version: VersionSchema }),
  Schema.Struct({
    type: Schema.Literal("field"),
    toggle: Schema.Enum(TOGGLE),
    field: Schema.String,
    fieldType: FieldTypeSchema,
    satisfiedByDefault: Schema.Boolean,
  }),
  allMember(() => ControlSchema),
  anyMember(() => ControlSchema),
  notMember(() => ControlSchema),
]);

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.origin-schema */
const OriginSchema = Schema.Union([
  Schema.Struct({ type: Schema.Enum(FIELD_ORIGIN), field: Schema.String }),
  Schema.Struct({ type: Schema.Literals(["uses-ref", "with-expression"]) }),
]);

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.env-schema */
const EnvSchema = Schema.Union([
  Schema.Struct({ type: Schema.Literal("string"), value: Schema.String }),
  Schema.Struct({ type: Schema.Literal("number"), value: Schema.Finite }),
  Schema.Struct({ type: Schema.Literal("boolean"), value: Schema.Boolean }),
]);

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.input */
const Input = Schema.Tuple([Schema.String, EnvSchema]);

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.origins */
const Origins = Schema.Array(OriginSchema);

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.evaluation-schema */
const EvaluationSchema = Schema.Struct({ verdict: Schema.String, origins: Origins });

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.control-case */
const ControlCase = Schema.Struct({
  id,
  control: ControlSchema,
  uses: Schema.String,
  inputs: Schema.Array(Input),
  result: EvaluationSchema,
});

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.fixed-schema */
const FixedSchema = Schema.Struct({ type: Schema.Literal("fixed"), pattern: Schema.String });

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.configurable-schema */
const ConfigurableSchema = Schema.Struct({
  type: Schema.Literal("configurable"),
  pattern: Schema.String,
  control: ControlSchema,
});

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.usage-case */
const UsageCase = Schema.Struct({
  id: Schema.String,
  source: Schema.String,
  step: Schema.Int,
  coordinate: Schema.Union([FixedSchema, ConfigurableSchema]),
  result: Schema.NullOr(Schema.Unknown),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    controlEval: Schema.Array(ControlCase),
    coordinateUsage: Schema.Array(UsageCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

type Case<Kind extends keyof Units> = Units[Kind][number];

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.not-built */
const NOT_BUILT = "fu4 built no input";

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

const coordinateOf = (found: Case<"coordinateUsage">): Coordinate => {
  if (found.coordinate.type === "fixed") {
    return fixed(found.coordinate.pattern);
  }
  return configurable(found.coordinate.pattern)(found.coordinate.control);
};

const evaluated = (found: Case<"controlEval">): Outcome => ({
  id: found.id,
  want: found.result,
  have: pipe(
    Result.getSuccess(parseUses(found.uses)),
    Option.filter((uses) => uses.type === "repository"),
    Option.match({
      onNone: () => "unparsed",
      onSome: (uses) =>
        evaluateControl({ uses, comments: [], inputs: new Map(found.inputs) })(found.control),
    }),
  ),
});

const usageOutcome = Effect.fn(function* usageOutcome(found: Case<"coordinateUsage">) {
  const usage = yield* builtFrom(
    { path: `.github/workflows/${found.id}.yml`, text: found.source },
    ({ kind, filename, source }) =>
      Option.gen(function* usageAtStep() {
        const input = yield* Result.getSuccess(inputOf(kind)(filename)(source));
        if (input.kind !== "workflow") {
          return yield* Option.none();
        }
        const job = yield* Arr.head(normalJobsOf(input));
        const step = yield* Arr.get(stepsOf(job), found.step);
        return Option.getOrNull(usageOf(coordinateOf(found))(stepView(step)));
      }),
  );
  return {
    id: found.id,
    want: found.result,
    have: Option.getOrElse(usage, (): unknown => NOT_BUILT),
  } satisfies Outcome;
});

/** @hime5 fu4-zizmor-audits.test.zizmor-controls.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for the controls and the usage of an action", () =>
  Effect.gen(function* matchesZizmorControls() {
    const units = yield* recorded;
    const usages = yield* Effect.forEach(units.coordinateUsage, usageOutcome, SEQUENTIAL);
    const outcomes = [...pipe(units.controlEval, Arr.map(evaluated)), ...usages];

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

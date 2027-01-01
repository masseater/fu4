import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { ContextExpr, Expr } from "@r_masseater/fu4-expression-tree/model";
import { parseExpression } from "@r_masseater/fu4-expression-tree/parser";
import {
  AS_RECORDED,
  builtFrom,
  verdictOf,
  zizmorUnits,
} from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { inputOf } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Effect, ManagedRuntime, Schema, Option, Result, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { expandsToStaticValues } from "./matrix.ts";
import type { MatrixView } from "./step.ts";
import { matrixOf, normalJobsOf } from "./workflow.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.id */
const id = Schema.String;

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.route */
const Route = Schema.Array(Schema.Union([Schema.String, Schema.Int]));

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.expansion-schema */
const ExpansionSchema = Schema.Struct({ path: Schema.String, value: Schema.String, route: Route });

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.static-schema */
const StaticSchema = Schema.Struct({ context: Schema.String, result: Schema.Boolean });

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.matrix-case */
const MatrixCase = Schema.Struct({
  id,
  source: Schema.String,
  job: Schema.String,
  expansions: Schema.Array(ExpansionSchema),
  indirectlyExpanded: Schema.Boolean,
  indirectInclusions: Schema.Boolean,
  indirectExclusions: Schema.Boolean,
  static: Schema.Array(StaticSchema),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    matrix: Schema.Array(MatrixCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

type Case<Kind extends keyof Units> = Units[Kind][number];

const isContext = (expr: Expr): expr is ContextExpr => expr.type === "context";

const contextOf = (text: string): Option.Option<ContextExpr> =>
  pipe(
    Result.getSuccess(parseExpression(text)),
    Option.map((spanned) => spanned.expr),
    Option.filter(isContext),
  );

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.not-built */
const NOT_BUILT = "fu4 built no input";

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

const staticOf =
  (matrix: MatrixView) =>
  ({ context }: { readonly context: string }): unknown => ({
    context,
    result: pipe(contextOf(context), Option.map(expandsToStaticValues(matrix)), Option.getOrNull),
  });

const viewJson =
  (found: Case<"matrix">) =>
  (matrix: MatrixView): unknown => ({
    expansions: pipe(
      matrix.expansions,
      Arr.map(({ path, value, location }) => ({ path, value, route: location.route })),
    ),
    indirectlyExpanded: Option.isSome(matrix.indirectlyExpanded),
    indirectInclusions: Option.isSome(matrix.indirectInclusions),
    indirectExclusions: Option.isSome(matrix.indirectExclusions),
    static: pipe(found.static, Arr.map(staticOf(matrix))),
  });

const matrixOutcome = Effect.fn(function* matrixOutcome(found: Case<"matrix">) {
  const matrix = yield* builtFrom(
    { path: `.github/workflows/${found.id}.yml`, text: found.source },
    ({ kind, filename, source }) =>
      Option.gen(function* matrixOfJob() {
        const input = yield* Result.getSuccess(inputOf(kind)(filename)(source));
        if (input.kind !== "workflow") {
          return yield* Option.none();
        }
        const job = yield* pipe(
          normalJobsOf(input),
          Arr.findFirst(({ id: name }) => name === found.job),
        );
        return yield* matrixOf(job);
      }),
  );
  return {
    id: found.id,
    want: {
      expansions: found.expansions,
      indirectlyExpanded: found.indirectlyExpanded,
      indirectInclusions: found.indirectInclusions,
      indirectExclusions: found.indirectExclusions,
      static: found.static,
    },
    have: Option.match(matrix, { onNone: () => NOT_BUILT, onSome: viewJson(found) }),
  } satisfies Outcome;
});

/** @hime5 fu4-zizmor-audits.test.zizmor-matrices.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for matrices", () =>
  Effect.gen(function* matchesZizmorMatrices() {
    const units = yield* recorded;
    const outcomes = yield* Effect.forEach(units.matrix, matrixOutcome, SEQUENTIAL);

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

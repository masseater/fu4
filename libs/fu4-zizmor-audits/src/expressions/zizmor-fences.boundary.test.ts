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

import { asBare, envIsStatic, extractAllFenced, extractFenced, fencedInRoute } from "./extract.ts";
import type { FencedAt } from "./extract.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.id */
const id = Schema.String;

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.fenced */
const Fenced = Schema.Struct({ raw: Schema.String, start: Schema.Int, end: Schema.Int });

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.fences */
const Fences = Schema.Array(Fenced);

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.fenced-case */
const FencedCase = Schema.Struct({
  id,
  text: Schema.String,
  offset: Schema.Int,
  bare: Schema.String,
  raw: Schema.String,
  start: Schema.Int,
  end: Schema.Int,
});

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.all-fenced-case */
const AllFencedCase = Schema.Struct({ id, text: Schema.String, result: Fences });

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.env-case */
const EnvCase = Schema.Struct({ id, context: Schema.String, result: Schema.Boolean });

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.input-fenced-case */
const InputFencedCase = Schema.Struct({
  id,
  input: Schema.Literals(["Action", "Workflow"]),
  source: Schema.String,
  result: Fences,
});

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    extractFenced: Schema.Array(FencedCase),
    extractAllFenced: Schema.Array(AllFencedCase),
    envIsStatic: Schema.Array(EnvCase),
    fencedInInput: Schema.Array(InputFencedCase),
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

const fencedJson = ({ expr, start, end }: FencedAt): unknown => ({ raw: expr.raw, start, end });

const fenced = (found: Case<"extractFenced">): Outcome => ({
  id: found.id,
  want: { bare: found.bare, raw: found.raw, start: found.start, end: found.end },
  have: pipe(
    extractFenced(found.text)(found.offset),
    Option.map(({ expr, start, end }) => ({ bare: asBare(expr), raw: expr.raw, start, end })),
    Option.getOrNull,
  ),
});

const allFenced = (found: Case<"extractAllFenced">): Outcome => ({
  id: found.id,
  want: found.result,
  have: pipe(extractAllFenced(found.text), Arr.map(fencedJson)),
});

const staticEnv = (found: Case<"envIsStatic">): Outcome => ({
  id: found.id,
  want: found.result,
  have: pipe(
    contextOf(found.context),
    Option.map((context) => envIsStatic(context)([])),
    Option.getOrNull,
  ),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.not-built */
const NOT_BUILT = "fu4 built no input";

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

const pathOf = ({ id: name, input }: Case<"fencedInInput">): string => {
  if (input === "Action") {
    return `${name}/action.yml`;
  }
  return `.github/workflows/${name}.yml`;
};

const fencedInInput = Effect.fn(function* fencedInInput(found: Case<"fencedInInput">) {
  const fences = yield* builtFrom(
    { path: pathOf(found), text: found.source },
    ({ kind, filename, source }) =>
      pipe(
        Result.getSuccess(inputOf(kind)(filename)(source)),
        Option.map(({ document }) => pipe(fencedInRoute(document)([]), Arr.map(fencedJson))),
      ),
  );
  return {
    id: found.id,
    want: found.result,
    have: Option.getOrElse(fences, (): unknown => NOT_BUILT),
  } satisfies Outcome;
});

/** @hime5 fu4-zizmor-audits.test.zizmor-fences.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for fenced expressions", () =>
  Effect.gen(function* matchesZizmorFences() {
    const units = yield* recorded;
    const inInputs = yield* Effect.forEach(units.fencedInInput, fencedInInput, SEQUENTIAL);
    const outcomes = [
      ...pipe(units.extractFenced, Arr.map(fenced)),
      ...pipe(units.extractAllFenced, Arr.map(allFenced)),
      ...pipe(units.envIsStatic, Arr.map(staticEnv)),
      ...inInputs,
    ];

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

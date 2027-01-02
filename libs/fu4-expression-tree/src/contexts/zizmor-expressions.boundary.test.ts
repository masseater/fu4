import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AS_RECORDED, gzippedFixtureText, verdictOf } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import {
  Array as Arr,
  Effect,
  ManagedRuntime,
  Match,
  Option,
  Order,
  Record as Rec,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { asBoolean, consteval } from "#/evaluation/index.ts";
import type {
  BinaryOp,
  ContextExpr,
  Evaluation,
  Expr,
  FunctionName,
  Literal,
  Origin,
  Spanned,
} from "#/nodes/index.ts";
import { parseExpression } from "#/parser/index.ts";

import { asPattern, childOf, matchesPattern, singleTail } from "./context.ts";
import {
  commutativeMatches,
  computedIndices,
  constevalSubexprs,
  contexts,
  dataflowContexts,
  leafExpressions,
} from "./walk.ts";

/** @hime5 fu4-expression-tree.test.zizmor-expressions.special-numbers */
const SPECIALS: Readonly<Record<string, number>> = {
  NaN: Number.NaN,
  inf: Infinity,
  "-inf": -Infinity,
};

/** @hime5 fu4-expression-tree.test.zizmor-expressions.functions */
const FUNCTIONS: readonly FunctionName[] = [
  "contains",
  "startswith",
  "endswith",
  "format",
  "join",
  "tojson",
  "fromjson",
  "hashfiles",
  "case",
  "success",
  "always",
  "cancelled",
  "failure",
];

/** @hime5 fu4-expression-tree.test.zizmor-expressions.binary-operators */
const OPS: readonly BinaryOp[] = ["and", "or", "eq", "neq", "gt", "ge", "lt", "le"];

/** @hime5 fu4-expression-tree.test.zizmor-expressions.recorded-evaluation */
type RecordedEvaluation =
  | { readonly type: "string"; readonly value: string }
  | { readonly type: "number"; readonly value: number }
  | { readonly type: "number"; readonly special: string }
  | { readonly type: "boolean"; readonly value: boolean }
  | { readonly type: "null" }
  | { readonly type: "array"; readonly items: readonly RecordedEvaluation[] }
  | {
      readonly type: "object";
      readonly entries: readonly (readonly [string, RecordedEvaluation])[];
    };

/** @hime5 fu4-expression-tree.test.zizmor-expressions.lazy-evaluation */
type LazyEvaluation = () => Schema.Codec<RecordedEvaluation>;

const itemsMember = (lazy: LazyEvaluation): Schema.Codec<RecordedEvaluation> =>
  Schema.Struct({ type: Schema.Literal("array"), items: Schema.Array(Schema.suspend(lazy)) });

const entryOf = (lazy: LazyEvaluation): Schema.Codec<readonly [string, RecordedEvaluation]> =>
  Schema.Tuple([Schema.String, Schema.suspend(lazy)]);

const entriesMember = (lazy: LazyEvaluation): Schema.Codec<RecordedEvaluation> =>
  Schema.Struct({ type: Schema.Literal("object"), entries: Schema.Array(entryOf(lazy)) });

/** @hime5 fu4-expression-tree.test.zizmor-expressions.scalar-schema */
const ScalarSchema = Schema.Union([
  Schema.Struct({ type: Schema.Literal("string"), value: Schema.String }),
  Schema.Struct({ type: Schema.Literal("number"), value: Schema.Finite }),
  Schema.Struct({ type: Schema.Literal("number"), special: Schema.String }),
  Schema.Struct({ type: Schema.Literal("boolean"), value: Schema.Boolean }),
  Schema.Struct({ type: Schema.Literal("null") }),
]);

const EvaluationSchema: Schema.Codec<RecordedEvaluation> = Schema.Union([
  ScalarSchema,
  itemsMember(() => EvaluationSchema),
  entriesMember(() => EvaluationSchema),
]);

const LiteralSchema: Schema.Codec<Literal> = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("number"), value: Schema.Finite }),
  Schema.Struct({ kind: Schema.Literal("string"), value: Schema.String }),
  Schema.Struct({ kind: Schema.Literal("boolean"), value: Schema.Boolean }),
  Schema.Struct({ kind: Schema.Literal("null") }),
]);

/** @hime5 fu4-expression-tree.test.zizmor-expressions.origin-schema */
const OriginSchema = Schema.Struct({ start: Schema.Int, end: Schema.Int, raw: Schema.String });

/** @hime5 fu4-expression-tree.test.zizmor-expressions.lazy-expr */
type LazyExpr = () => Schema.Codec<Expr>;

const spannedOf = (lazy: LazyExpr): Schema.Codec<Spanned> =>
  Schema.Struct({ origin: OriginSchema, expr: Schema.suspend(lazy) });

const callMember = (lazy: LazyExpr): Schema.Codec<Expr> =>
  Schema.Struct({
    type: Schema.Literal("call"),
    func: Schema.Literals(FUNCTIONS),
    args: Schema.Array(spannedOf(lazy)),
  });

const innerMember =
  (type: "index" | "not") =>
  (lazy: LazyExpr): Schema.Codec<Expr> =>
    Schema.Struct({ type: Schema.Literal(type), inner: spannedOf(lazy) });

const partsMember = (lazy: LazyExpr): Schema.Codec<Expr> =>
  Schema.Struct({ type: Schema.Literal("context"), parts: Schema.Array(spannedOf(lazy)) });

const binaryMember = (lazy: LazyExpr): Schema.Codec<Expr> =>
  Schema.Struct({
    type: Schema.Literal("binary"),
    lhs: spannedOf(lazy),
    op: Schema.Literals(OPS),
    rhs: spannedOf(lazy),
  });

const ExprSchema: Schema.Codec<Expr> = Schema.Union([
  Schema.Struct({ type: Schema.Literal("literal"), literal: LiteralSchema }),
  Schema.Struct({ type: Schema.Literal("star") }),
  Schema.Struct({ type: Schema.Literal("identifier"), name: Schema.String }),
  callMember(() => ExprSchema),
  innerMember("index")(() => ExprSchema),
  innerMember("not")(() => ExprSchema),
  partsMember(() => ExprSchema),
  binaryMember(() => ExprSchema),
]);

/** @hime5 fu4-expression-tree.test.zizmor-expressions.parse-schema */
const ParseSchema = Schema.Struct({
  id: Schema.String,
  src: Schema.String,
  error: Schema.optionalKey(Schema.String),
  ast: Schema.optionalKey(Schema.Unknown),
  consteval: Schema.optionalKey(Schema.Unknown),
  contexts: Schema.optionalKey(Schema.Unknown),
  dataflowContexts: Schema.optionalKey(Schema.Unknown),
  leafExpressions: Schema.optionalKey(Schema.Unknown),
  computedIndices: Schema.optionalKey(Schema.Unknown),
  constevalSubexprs: Schema.optionalKey(Schema.Unknown),
});

/** @hime5 fu4-expression-tree.test.zizmor-expressions.pattern-schema */
const PatternSchema = Schema.Struct({
  id: Schema.String,
  pattern: Schema.String,
  context: Schema.String,
  result: Schema.Boolean,
});

/** @hime5 fu4-expression-tree.test.zizmor-expressions.boolean-schema */
const BooleanSchema = Schema.Struct({
  id: Schema.String,
  value: EvaluationSchema,
  result: Schema.Boolean,
});

/** @hime5 fu4-expression-tree.test.zizmor-expressions.empty-array-schema */
const EmptyArraySchema = Schema.Struct({
  type: Schema.Literal("array"),
  items: Schema.Tuple([]),
});

/** @hime5 fu4-expression-tree.test.zizmor-expressions.number-schema */
const NumberSchema = Schema.Struct({
  id: Schema.String,
  value: Schema.Union([ScalarSchema, EmptyArraySchema]),
  result: Schema.String,
});

/** @hime5 fu4-expression-tree.test.zizmor-expressions.commutative-schema */
const CommutativeSchema = Schema.Struct({
  id: Schema.String,
  lhs: ExprSchema,
  rhs: ExprSchema,
  result: Schema.Boolean,
});

type ParseCase = typeof ParseSchema.Type;

type PatternCase = typeof PatternSchema.Type;

type BooleanCase = typeof BooleanSchema.Type;

type NumberCase = typeof NumberSchema.Type;

type CommutativeCase = typeof CommutativeSchema.Type;

/** @hime5 fu4-expression-tree.test.zizmor-expressions.recorded */
const Recorded = Schema.fromJsonString(
  Schema.Struct({
    parse: Schema.Array(ParseSchema),
    parentOf: Schema.Array(PatternSchema),
    patternMatches: Schema.Array(PatternSchema),
    asBoolean: Schema.Array(BooleanSchema),
    asNumber: Schema.Array(NumberSchema),
    commutative: Schema.Array(CommutativeSchema),
  }),
);

const specialNumber = (text: string): number =>
  Option.getOrElse(Rec.get(SPECIALS, text), () => Number(text));

const evaluationOf = (recorded: RecordedEvaluation): Evaluation => {
  if ("special" in recorded) {
    return { type: "number", value: specialNumber(recorded.special) };
  }
  if (recorded.type === "array") {
    return { type: "array", items: pipe(recorded.items, Arr.map(evaluationOf)) };
  }
  if (recorded.type === "object") {
    const entries = pipe(
      recorded.entries,
      Arr.map(([key, inner]) => [key, evaluationOf(inner)] as const),
    );
    return { type: "object", entries: new Map(entries) };
  }
  return recorded;
};

/** @hime5 fu4-expression-tree.test.zizmor-expressions.fixture-path */
const FIXTURE = "../fixtures/zizmor/expressions.json.gz";

/** @hime5 fu4-expression-tree.test.zizmor-expressions.parse-failed */
const PARSE_FAILED = "parse failed";

const byKey = Order.mapInput(Order.String, ([key]: readonly [string, unknown]) => key);

/** @hime5 fu4-expression-tree.test.zizmor-expressions.without-sign */
const WITHOUT_SIGN = 0;

/** @hime5 fu4-expression-tree.test.zizmor-expressions.positive-above */
const POSITIVE_ABOVE = 0;

const unsigned = (value: number): number => value + WITHOUT_SIGN;

const specialOf = (value: number): string => {
  if (Number.isNaN(value)) {
    return "NaN";
  }
  if (value > POSITIVE_ABOVE) {
    return "inf";
  }
  return "-inf";
};

const evaluationJson = (value: Evaluation): unknown => {
  if (value.type === "number" && !Number.isFinite(value.value)) {
    return { type: "number", special: specialOf(value.value) };
  }
  if (value.type === "number") {
    return { type: "number", value: unsigned(value.value) };
  }
  if (value.type === "array") {
    return { type: "array", items: pipe(value.items, Arr.map(evaluationJson)) };
  }
  if (value.type === "object") {
    const entries = pipe(
      [...value.entries],
      Arr.map(([key, inner]) => [key, evaluationJson(inner)] as const),
    );
    return { type: "object", entries: Arr.sort(entries, byKey) };
  }
  return value;
};

const originJson = ({ start, end, raw }: Origin): unknown => ({ start, end, raw });

const finiteOrNull = (value: number): number | null =>
  Option.getOrNull(Option.liftPredicate(unsigned(value), Number.isFinite));

const literalJson = (literal: Literal): unknown => {
  if (literal.kind === "number") {
    return { kind: "number", value: finiteOrNull(literal.value) };
  }
  return literal;
};

/** @hime5 fu4-expression-tree.test.zizmor-expressions.recur */
type Recur = (spanned: Spanned) => unknown;

const exprJson =
  (recur: Recur) =>
  (expr: Expr): unknown =>
    Match.value(expr).pipe(
      Match.discriminatorsExhaustive("type")({
        literal: ({ literal }) => ({ type: "literal", literal: literalJson(literal) }),
        star: (star) => star,
        identifier: (identifier) => identifier,
        call: ({ func, args }) => ({ type: "call", func, args: pipe(args, Arr.map(recur)) }),
        index: ({ inner }) => ({ type: "index", inner: recur(inner) }),
        context: ({ parts }) => ({ type: "context", parts: pipe(parts, Arr.map(recur)) }),
        binary: ({ lhs, op, rhs }) => ({ type: "binary", lhs: recur(lhs), op, rhs: recur(rhs) }),
        not: ({ inner }) => ({ type: "not", inner: recur(inner) }),
      }),
    );

const spannedJson = (spanned: Spanned): unknown => ({
  origin: originJson(spanned.origin),
  expr: exprJson(spannedJson)(spanned.expr),
});

const contextJson = ({ context, spanned }: ReturnType<typeof contexts>[number]): unknown => ({
  origin: originJson(spanned.origin),
  singleTail: Option.getOrNull(singleTail(context)),
  pattern: Option.getOrNull(asPattern(context)),
});

const originOf = (spanned: Spanned): unknown => originJson(spanned.origin);

const subexprJson = ([spanned, value]: readonly [Spanned, Evaluation]): unknown => [
  originOf(spanned),
  evaluationJson(value),
];

const recordedOf = (found: ParseCase): unknown => {
  if (Str.isString(found.error)) {
    return PARSE_FAILED;
  }
  return {
    ast: found.ast,
    consteval: found.consteval,
    contexts: found.contexts,
    dataflow: found.dataflowContexts,
    leaves: found.leafExpressions,
    indices: found.computedIndices,
    subexprs: found.constevalSubexprs,
  };
};

const parsedOf = (spanned: Spanned): unknown => ({
  ast: spannedJson(spanned),
  consteval: consteval(spanned.expr).pipe(Option.map(evaluationJson), Option.getOrNull),
  contexts: pipe(contexts(spanned), Arr.map(contextJson)),
  dataflow: pipe(
    dataflowContexts(spanned),
    Arr.map((at) => originOf(at.spanned)),
  ),
  leaves: pipe(leafExpressions(spanned), Arr.map(originOf)),
  indices: pipe(computedIndices(spanned), Arr.map(originOf)),
  subexprs: pipe(constevalSubexprs(spanned), Arr.map(subexprJson)),
});

const parseOutcome = (found: ParseCase): Outcome => ({
  id: found.id,
  want: recordedOf(found),
  have: Result.match(parseExpression(found.src), {
    onFailure: () => PARSE_FAILED,
    onSuccess: parsedOf,
  }),
});

const isContext = (expr: Expr): expr is ContextExpr => expr.type === "context";

const contextOf = (text: string): Option.Option<ContextExpr> =>
  pipe(
    Result.getSuccess(parseExpression(text)),
    Option.map((spanned) => spanned.expr),
    Option.filter(isContext),
  );

const patternOutcome =
  (check: (pattern: string) => (context: ContextExpr) => boolean) =>
  (found: PatternCase): Outcome => ({
    id: found.id,
    want: found.result,
    have: Option.match(contextOf(found.context), {
      onNone: () => PARSE_FAILED,
      onSome: check(found.pattern),
    }),
  });

const booleanOutcome = (found: BooleanCase): Outcome => ({
  id: found.id,
  want: found.result,
  have: asBoolean(evaluationOf(found.value)),
});

const written = (value: NumberCase["value"]): string => {
  if ("special" in value) {
    return String(specialNumber(value.special));
  }
  if (value.type === "string") {
    return `'${Str.replaceAll("'", "''")(value.value)}'`;
  }
  if (value.type === "array") {
    return "fromJSON('[]')";
  }
  if (value.type === "null") {
    return value.type;
  }
  return String(value.value);
};

const isTrue = (text: string): boolean =>
  pipe(
    Result.getSuccess(parseExpression(text)),
    Option.flatMap(({ expr }) => consteval(expr)),
    Option.exists((value) => value.type === "boolean" && value.value),
  );

const shownNumber = (value: string, expected: string): string => {
  if (!isTrue(`${value} <= Infinity`)) {
    return "NaN";
  }
  if (isTrue(`${value} == ${expected}`)) {
    return expected;
  }
  return "another number";
};

const numberOutcome = (found: NumberCase): Outcome => {
  const want = String(specialNumber(found.result));
  return { id: found.id, want, have: shownNumber(written(found.value), want) };
};

const commutativeOutcome = (found: CommutativeCase): Outcome => ({
  id: found.id,
  want: found.result,
  have: commutativeMatches(found.lhs)(found.rhs),
});

/** @hime5 fu4-expression-tree.test.zizmor-expressions.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("evaluates every expression zizmor's unit tests evaluate as zizmor does", () =>
  Effect.gen(function* matchesZizmor() {
    const text = yield* gzippedFixtureText(import.meta.url, FIXTURE);
    const found = yield* Schema.decodeEffect(Recorded)(text);
    const outcomes = [
      ...pipe(found.parse, Arr.map(parseOutcome)),
      ...pipe(found.parentOf, Arr.map(patternOutcome(childOf))),
      ...pipe(found.patternMatches, Arr.map(patternOutcome(matchesPattern))),
      ...pipe(found.asBoolean, Arr.map(booleanOutcome)),
      ...pipe(found.asNumber, Arr.map(numberOutcome)),
      ...pipe(found.commutative, Arr.map(commutativeOutcome)),
    ];

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

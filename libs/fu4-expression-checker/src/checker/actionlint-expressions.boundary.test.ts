import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  AS_RECORDED,
  fixtureText,
  gzippedFixtureText,
  knownIds,
  verdictOf,
} from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import {
  Array as Arr,
  Effect,
  ManagedRuntime,
  Option,
  Record as Rec,
  Result,
  Schema,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { NOWHERE } from "#/availability/index.ts";
import { parse } from "#/syntax/index.ts";
import type { Expr, ExprError } from "#/syntax/index.ts";
import { describe, objectOf } from "#/value-types/index.ts";
import type { ExprType, ObjectType } from "#/value-types/index.ts";

import { checkIn } from "./check-in.ts";
import type { Checked } from "./check-in.ts";
import { varsFor } from "./context-types.ts";
import type { ContextTypes } from "./context-types.ts";

/** @hime5 fu4-expression-checker.test.actionlint-expressions.fixture */
const FIXTURE = "../fixtures/actionlint/expressions.json.gz";

/** @hime5 fu4-expression-checker.test.actionlint-expressions.known-failures */
const KNOWN = "../fixtures/actionlint/expressions-known-failures.txt";

/** @hime5 fu4-expression-checker.test.actionlint-expressions.dispatch-update */
const DISPATCH = "dispatchInputs";

/** @hime5 fu4-expression-checker.test.actionlint-expressions.inputs-update */
const INPUTS = "inputs";

/** @hime5 fu4-expression-checker.test.actionlint-expressions.preceding-update */
const PRECEDING_UPDATE = 1;

/** @hime5 fu4-expression-checker.test.actionlint-expressions.custom-functions */
const CUSTOM_FUNCTIONS = "not run: custom function signatures";

/** @hime5 fu4-expression-checker.test.actionlint-expressions.recorded-object */
interface RecordedObject {
  readonly kind: "object";
  readonly props: Readonly<Record<string, RecordedType>>;
  readonly mapped: RecordedType | null;
}

/** @hime5 fu4-expression-checker.test.actionlint-expressions.recorded-array */
interface RecordedArray {
  readonly kind: "array";
  readonly elem: RecordedType;
  readonly deref: boolean;
}

/** @hime5 fu4-expression-checker.test.actionlint-expressions.primitive-schema */
const PrimitiveSchema = Schema.Struct({
  kind: Schema.Literals(["any", "null", "number", "bool", "string"]),
});

/** @hime5 fu4-expression-checker.test.actionlint-expressions.recorded-type */
type RecordedType = typeof PrimitiveSchema.Type | RecordedObject | RecordedArray;

/** @hime5 fu4-expression-checker.test.actionlint-expressions.lazy */
type Lazy = () => Schema.Codec<RecordedType>;

const objectMember = (lazy: Lazy): Schema.Codec<RecordedObject> =>
  Schema.Struct({
    kind: Schema.Literal("object"),
    props: Schema.Record(Schema.String, Schema.suspend(lazy)),
    mapped: Schema.NullOr(Schema.suspend(lazy)),
  });

const arrayMember = (lazy: Lazy): Schema.Codec<RecordedArray> =>
  Schema.Struct({
    kind: Schema.Literal("array"),
    elem: Schema.suspend(lazy),
    deref: Schema.Boolean,
  });

const TypeSchema: Schema.Codec<RecordedType> = Schema.Union([
  PrimitiveSchema,
  objectMember(() => TypeSchema),
  arrayMember(() => TypeSchema),
]);

/** @hime5 fu4-expression-checker.test.actionlint-expressions.error-schema */
const ErrorSchema = Schema.Struct({
  message: Schema.String,
  line: Schema.Int,
  column: Schema.Int,
});

/** @hime5 fu4-expression-checker.test.actionlint-expressions.parse-schema */
const ParseSchema = Schema.Struct({
  id: Schema.String,
  src: Schema.String,
  error: Schema.NullOr(ErrorSchema),
});

/** @hime5 fu4-expression-checker.test.actionlint-expressions.update-schema */
const UpdateSchema = Schema.Struct({ name: Schema.String, type: TypeSchema });

/** @hime5 fu4-expression-checker.test.actionlint-expressions.check-schema */
const CheckSchema = Schema.Struct({
  id: Schema.String,
  src: Schema.String,
  untrusted: Schema.Boolean,
  configVars: Schema.String.pipe(Schema.Array, Schema.NullOr),
  contexts: Schema.Array(Schema.String),
  specialFunctions: Schema.Array(Schema.String),
  updates: Schema.Array(UpdateSchema),
  vars: Schema.Record(Schema.String, TypeSchema),
  removedVars: Schema.Array(Schema.String),
  customFunctions: Schema.Boolean,
  type: Schema.String,
  errors: Schema.Array(ErrorSchema),
});

type ParseCase = typeof ParseSchema.Type;

type CheckCase = typeof CheckSchema.Type;

type Update = typeof UpdateSchema.Type;

/** @hime5 fu4-expression-checker.test.actionlint-expressions.recorded-schema */
const Recorded = Schema.fromJsonString(
  Schema.Struct({ parses: Schema.Array(ParseSchema), checks: Schema.Array(CheckSchema) }),
);

const errorKey = ({
  message,
  line,
  column,
}: Pick<ExprError, "message" | "line" | "column">): string =>
  `${String(line)}:${String(column)} ${message}`;

const typeOf = (recorded: RecordedType): ExprType => {
  if (recorded.kind === "object") {
    return objectOf(pipe(recorded.props, Rec.map(typeOf)))(
      pipe(Option.fromNullishOr(recorded.mapped), Option.map(typeOf)),
    );
  }
  if (recorded.kind === "array") {
    return { kind: "array", elem: typeOf(recorded.elem), deref: recorded.deref };
  }
  return { kind: recorded.kind };
};

const objectTypeOf = (recorded: RecordedType): ObjectType => {
  const type = typeOf(recorded);
  if (type.kind === "object") {
    return type;
  }
  return objectOf({})(Option.none());
};

const followsDispatch = (updates: readonly Update[], index: number): boolean =>
  pipe(
    Arr.get(updates, index - PRECEDING_UPDATE),
    Option.exists((before) => before.name === DISPATCH),
  );

const contextTypesOf = (updates: readonly Update[]): ContextTypes => {
  const own = pipe(
    updates,
    Arr.filter(({ name }, index) => name !== INPUTS || !followsDispatch(updates, index)),
  );
  const typeOfUpdate = (wanted: keyof ContextTypes): Option.Option<ObjectType> =>
    pipe(
      own,
      Arr.findFirst(({ name }) => name === wanted),
      Option.map(({ type }) => objectTypeOf(type)),
    );
  return {
    matrix: typeOfUpdate("matrix"),
    steps: typeOfUpdate("steps"),
    needs: typeOfUpdate("needs"),
    jobs: typeOfUpdate("jobs"),
    secrets: typeOfUpdate("secrets"),
    inputs: typeOfUpdate(INPUTS),
    dispatchInputs: typeOfUpdate(DISPATCH),
  };
};

const parseOutcome = (found: ParseCase): Outcome => ({
  id: found.id,
  want: pipe(Option.fromNullishOr(found.error), Option.map(errorKey), Option.toArray),
  have: Result.match(parse(found.src).result, {
    onFailure: (error) => [errorKey(error)],
    onSuccess: () => [],
  }),
});

const checkedAs = (found: CheckCase): ((expr: Expr) => Checked) => {
  const vars = pipe(
    varsFor(contextTypesOf(found.updates)),
    Rec.filter((_type, name) => !Arr.contains(found.removedVars, name)),
  );
  return checkIn({
    ...NOWHERE,
    contexts: found.contexts,
    functions: found.specialFunctions,
    vars: { ...vars, ...pipe(found.vars, Rec.map(typeOf)) },
    untrusted: found.untrusted,
    configVars: Option.fromNullishOr(found.configVars),
  });
};

const checkOutcome = (found: CheckCase): Outcome => {
  const want = [`type ${found.type}`, ...pipe(found.errors, Arr.map(errorKey))];
  if (found.customFunctions) {
    return { id: found.id, want, have: [CUSTOM_FUNCTIONS] };
  }
  return Result.match(parse(found.src).result, {
    onFailure: (error) => ({ id: found.id, want, have: [`parse ${errorKey(error)}`] }),
    onSuccess: (expr) => {
      const checked = checkedAs(found)(expr);
      return {
        id: found.id,
        want,
        have: [`type ${describe(checked.type)}`, ...pipe(checked.errors, Arr.map(errorKey))],
      };
    },
  });
};

/** @hime5 fu4-expression-checker.test.actionlint-expressions.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("parses and checks every expression actionlint's tests check as actionlint does", () =>
  Effect.gen(function* matchesEveryExpression() {
    const text = yield* gzippedFixtureText(import.meta.url, FIXTURE);
    const { parses, checks } = yield* Schema.decodeEffect(Recorded)(text);
    const knownText = yield* fixtureText(import.meta.url, KNOWN);
    const known = knownIds(knownText);
    const outcomes = [
      ...pipe(parses, Arr.map(parseOutcome)),
      ...pipe(checks, Arr.map(checkOutcome)),
    ];

    expect(verdictOf(known)(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

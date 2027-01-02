import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { Array as Arr, Match, Option, Record as Rec, Result, String as Str, pipe } from "effect";
import {
  constant,
  constantFrom,
  integer,
  letrec,
  nat,
  oneof,
  record,
  uniqueArray,
} from "fast-check";
import type { Arbitrary } from "fast-check";

import type { AvailabilityKey } from "#/availability/index.ts";
import { parse } from "#/syntax/index.ts";
import { describe as describeType } from "#/value-types/index.ts";

import { check } from "./index.ts";

/** @hime5 fu4-expression-checker.test.checker.runs */
const RUNS = 200;

/** @hime5 fu4-expression-checker.test.checker.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-expression-checker.test.checker.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-expression-checker.test.checker.step-script */
const STEP_SCRIPT = "jobs.<job_id>.steps.run";

/** @hime5 fu4-expression-checker.test.checker.checked */
interface Checked {
  readonly type: string;
  readonly errors: readonly string[];
}

const checkedAt = (source: string, key: AvailabilityKey): ReturnType<ReturnType<typeof check>> =>
  pipe(
    parse(`${source} }}`).result,
    Result.getOrThrow,
    check({
      key: Option.some(key),
      untrusted: true,
      configVars: Option.none(),
      types: {
        matrix: Option.none(),
        steps: Option.none(),
        needs: Option.none(),
        jobs: Option.none(),
        secrets: Option.none(),
        inputs: Option.none(),
        dispatchInputs: Option.none(),
      },
    }),
  );

const checked = (source: string, key: AvailabilityKey): Checked => {
  const { type, errors } = checkedAt(source, key);
  const messages = pipe(
    errors,
    Arr.map(({ message }) => message),
  );
  return { type: describeType(type), errors: messages };
};

/** @hime5 fu4-expression-checker.test.checker.scalars */
const SCALARS = { '"x"': "string", "1.5": "number", true: "bool", null: "null" } as const;

/** @hime5 fu4-expression-checker.test.checker.json */
type Json =
  | { readonly kind: "scalar"; readonly text: keyof typeof SCALARS }
  | { readonly kind: "list"; readonly of: Json; readonly length: number }
  | { readonly kind: "object"; readonly names: readonly string[]; readonly of: Json };

const jsonOf: (json: Json) => string = Match.type<Json>().pipe(
  Match.discriminatorsExhaustive("kind")({
    scalar: ({ text }) => text,
    list: ({ of, length }) => {
      const items = Arr.makeBy(length, () => jsonOf(of));
      return `[${Arr.join(items, ", ")}]`;
    },
    object: ({ names, of }) => {
      const properties = pipe(
        names,
        Arr.map((name) => `"${name}": ${jsonOf(of)}`),
      );
      return `{${Arr.join(properties, ", ")}}`;
    },
  }),
);

const typeOf: (json: Json) => string = Match.type<Json>().pipe(
  Match.discriminatorsExhaustive("kind")({
    scalar: ({ text }) => SCALARS[text],
    list: ({ of }) => `array<${typeOf(of)}>`,
    object: ({ names, of }) => {
      const properties = pipe(
        ["a", "b", "c"],
        Arr.filter((name) => Arr.contains(names, name)),
        Arr.map((name) => `${name}: ${typeOf(of)}`),
      );
      return `{${Arr.join(properties, "; ")}}`;
    },
  }),
);

/** @hime5 fu4-expression-checker.test.checker.name-arbitrary */
const propertyName = constantFrom("c", "a", "b");

/** @hime5 fu4-expression-checker.test.checker.scalar-arbitrary */
const scalar = constantFrom(...Rec.keys(SCALARS));

/** @hime5 fu4-expression-checker.test.checker.json-arbitrary */
const jsons: Arbitrary<Json> = letrec<{ readonly json: Json }>((tie) => {
  const of = tie("json");
  return {
    json: oneof(
      { maxDepth: 3, withCrossShrink: true },
      record({ kind: constant("scalar"), text: scalar }),
      record({ kind: constant("list"), of, length: integer({ min: 1, max: 3 }) }),
      record({ kind: constant("object"), names: uniqueArray(propertyName, { minLength: 1 }), of }),
    ),
  };
}).json;

oracleProperty<Json, readonly Observation[]>({
  id: "fu4-rules.expression.json-types",
  owns: ["src/value-types/of-json.ts#ofJson", "src/value-types/types.ts#describe"],
  law: {
    statement:
      "The type of fromJSON on a literal is the shape of the JSON value: scalars by their kind, a list by the type of its items, and an object by the types of its properties in the order of their names.",
    authority: "typeOfJSONValue of actionlint",
    limits: "Lists whose items have the same shape, and no empty lists or objects.",
  },
  histories: { arbitrary: jsons, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: (json) => [{ checkpoint: "checked", value: { type: typeOf(json), errors: [] } }],
  driver: (json, observe) => {
    observe("checked", checked(`fromJSON('${jsonOf(json)}')`, STEP_SCRIPT));
  },
  check: (_json, observations, expected) =>
    differs("checked", "types of JSON", observations, expected) ?? pass,
});

/** @hime5 fu4-expression-checker.test.checker.contexts */
const CONTEXTS: readonly string[] = [
  "env",
  "github",
  "inputs",
  "job",
  "matrix",
  "needs",
  "runner",
  "secrets",
  "steps",
  "strategy",
  "vars",
];

/** @hime5 fu4-expression-checker.test.checker.available */
const AVAILABLE = {
  concurrency: ["github", "inputs", "vars"],
  "jobs.<job_id>.if": ["github", "inputs", "needs", "vars"],
  "jobs.<job_id>.env": ["github", "inputs", "matrix", "needs", "secrets", "strategy", "vars"],
  [STEP_SCRIPT]: CONTEXTS,
} satisfies Partial<Record<AvailabilityKey, readonly string[]>>;

/** @hime5 fu4-expression-checker.test.checker.use */
interface Use {
  readonly place: keyof typeof AVAILABLE;
  readonly name: string;
}

/** @hime5 fu4-expression-checker.test.checker.place-arbitrary */
const placeName = constantFrom(...Rec.keys(AVAILABLE));

const complaintsAbout = ({ place, name }: Use): readonly string[] => {
  if (!Arr.contains(CONTEXTS, name)) {
    return [`undefined variable "${name}"`];
  }
  if (Arr.contains(AVAILABLE[place], name)) {
    return [];
  }
  return [`context "${name}" is not allowed here`];
};

const firstSentence = (message: string): string => Str.replace(/\. .*$/u, "")(message);

oracleProperty<Use, readonly Observation[]>({
  id: "fu4-rules.expression.available-contexts",
  owns: ["src/checker/checker.ts#check"],
  law: {
    statement:
      "A name that is no context is undefined, and a context that GitHub does not offer at the place of the expression is not allowed there.",
    authority:
      "https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability",
    limits: "Four places.",
  },
  histories: {
    arbitrary: record({
      place: placeName,
      name: constantFrom(...CONTEXTS, "foo", "action"),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (use) => [{ checkpoint: "errors", value: complaintsAbout(use) }],
  driver: ({ place, name }, observe) => {
    const { errors } = checked(name, place);
    observe("errors", pipe(errors, Arr.map(firstSentence)));
  },
  check: (_use, observations, expected) =>
    differs("errors", "contexts by place", observations, expected) ?? pass,
});

/** @hime5 fu4-expression-checker.test.checker.strategy */
const STRATEGY: Readonly<Record<string, string>> = {
  "fail-fast": "bool",
  "job-index": "number",
  "job-total": "number",
  "max-parallel": "number",
};

/** @hime5 fu4-expression-checker.test.checker.strategy-type */
const STRATEGY_TYPE = pipe(
  Rec.toEntries(STRATEGY),
  Arr.map(([name, type]) => `${name}: ${type}`),
  Arr.join("; "),
);

const propertyCheck = (property: string): Checked =>
  pipe(
    Rec.get(STRATEGY, property),
    Option.match({
      onNone: () => ({
        type: "any",
        errors: [`property "${property}" is not defined in object type {${STRATEGY_TYPE}}`],
      }),
      onSome: (type) => ({ type, errors: [] }),
    }),
  );

oracleProperty<string, readonly Observation[]>({
  id: "fu4-rules.expression.context-properties",
  owns: ["src/checker/check-object-deref.ts#checkObjectDeref"],
  law: {
    statement:
      "A documented property of a context has its documented type, and any other property is not defined in the type of the context.",
    authority:
      "https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#strategy-context",
    limits: "The strategy context.",
  },
  histories: { enumerated: [...Rec.keys(STRATEGY), "nope", "job"] },
  model: (property) => [{ checkpoint: "checked", value: propertyCheck(property) }],
  driver: (property, observe) => {
    observe("checked", checked(`strategy.${property}`, STEP_SCRIPT));
  },
  check: (_property, observations, expected) =>
    differs("checked", "documented properties", observations, expected) ?? pass,
});

/** @hime5 fu4-expression-checker.test.checker.format */
interface Format {
  readonly holders: readonly number[];
  readonly values: readonly string[];
}

const formatOf = (holders: readonly number[]): string =>
  pipe(
    holders,
    Arr.map((index) => `{${String(index)}}`),
    Arr.join(" "),
  );

const formatErrors = ({ holders, values }: Format): readonly string[] => {
  const format = `format string "${formatOf(holders)}"`;
  const unused = pipe(
    values,
    Arr.map((_value, index) => index),
    Arr.filter((index) => !Arr.contains(holders, index)),
    Arr.map(
      (index) =>
        `${format} does not contain placeholder {${String(index)}}. remove argument which is unused in the format string`,
    ),
  );
  const missing = pipe(
    Arr.range(values.length, Math.max(values.length, ...holders)),
    Arr.filter((index) => Arr.contains(holders, index)),
    Arr.map(
      (index) =>
        `${format} contains placeholder {${String(index)}} but only ${String(values.length)} arguments are given to format`,
    ),
  );
  return [...unused, ...missing];
};

/** @hime5 fu4-expression-checker.test.checker.holder-arbitrary */
const holder = nat({ max: 9 });

/** @hime5 fu4-expression-checker.test.checker.replacement */
const replacement = constantFrom("1", "'x'", "github.sha", "true");

oracleProperty<Format, readonly Observation[]>({
  id: "fu4-rules.expression.format-arguments",
  owns: ["src/checker/check-builtin.ts#checkBuiltin"],
  law: {
    statement:
      "A format string has a placeholder for each argument of format and an argument for each placeholder; each argument and each placeholder without the other is an error.",
    authority: "checkBuiltinFuncCall of actionlint",
    limits: "One to four arguments and placeholders up to {9}.",
  },
  histories: {
    arbitrary: record({
      holders: uniqueArray(holder, { minLength: 1, maxLength: 5 }),
      values: uniqueArray(replacement, { minLength: 1, maxLength: 4 }),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (format) => [
    { checkpoint: "checked", value: { type: "string", errors: formatErrors(format) } },
  ],
  driver: ({ holders, values }, observe) => {
    const args = Arr.join([`'${formatOf(holders)}'`, ...values], ", ");
    observe("checked", checked(`format(${args})`, STEP_SCRIPT));
  },
  check: (_format, observations, expected) =>
    differs("checked", "placeholders and arguments", observations, expected) ?? pass,
});

/** @hime5 fu4-expression-checker.test.checker.argument-lists */
const ARGUMENT_LISTS: Readonly<Record<string, string>> = {
  "": "0",
  "'a'": "1",
  "'a', 'b'": "2",
  "'a', 'b', 'c'": "3",
};

/** @hime5 fu4-expression-checker.test.checker.call */
interface Call {
  readonly name: string;
  readonly list: string;
}

/** @hime5 fu4-expression-checker.test.checker.argument-list-arbitrary */
const argumentList = constantFrom(...Rec.keys(ARGUMENT_LISTS));

const arityErrors = ({ name, list }: Call): readonly string[] => {
  const count = ARGUMENT_LISTS[list] ?? "";
  if (count === "2") {
    return [];
  }
  return [
    `number of arguments is wrong. function "${name}(string, string) -> bool" takes 2 parameters but ${count} arguments are given`,
  ];
};

oracleProperty<Call, readonly Observation[]>({
  id: "fu4-rules.expression.call-arity",
  owns: ["src/checker/check-call.ts#checkCall"],
  law: {
    statement:
      "A call with another number of arguments than its function takes is an error that shows the function, the number it takes and the number given.",
    authority: "checkFuncSignature of actionlint",
    limits: "Two functions that take two strings.",
  },
  histories: {
    arbitrary: record({
      name: constantFrom("startsWith", "endsWith"),
      list: argumentList,
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (call) => [{ checkpoint: "errors", value: arityErrors(call) }],
  driver: ({ name, list }, observe) => {
    observe("errors", checked(`${name}(${list})`, STEP_SCRIPT).errors);
  },
  check: (_call, observations, expected) =>
    differs("errors", "number of arguments", observations, expected) ?? pass,
});

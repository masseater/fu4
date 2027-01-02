import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import {
  Array as Arr,
  Match,
  Option,
  Predicate,
  Record as Rec,
  Result,
  String as Str,
  pipe,
} from "effect";
import {
  array,
  constant,
  constantFrom,
  integer,
  letrec,
  nat,
  oneof,
  record,
  string,
} from "fast-check";
import type { Arbitrary } from "fast-check";

import { parse } from "./index.ts";

/** @hime5 fu4-expression-checker.test.parser.runs */
const RUNS = 300;

/** @hime5 fu4-expression-checker.test.parser.first-seed */
const FIRST_SEED = 1;

/** @hime5 fu4-expression-checker.test.parser.tighter */
const TIGHTER = 1;

/** @hime5 fu4-expression-checker.test.parser.columns-from-one */
const COLUMNS_FROM_ONE = 1;

/** @hime5 fu4-expression-checker.test.parser.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [FIRST_SEED];

/** @hime5 fu4-expression-checker.test.parser.int32-max */
const INT32_MAX = 2_147_483_647;

/** @hime5 fu4-expression-checker.test.parser.int32-overflow */
const INT32_OVERFLOW = 2_147_483_648;

/** @hime5 fu4-expression-checker.test.parser.levels */
const LEVELS = { "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 3, "<=": 3, ">": 3, ">=": 3 } as const;

/** @hime5 fu4-expression-checker.test.parser.node-types */
const NODE_TYPES = {
  "||": "logical",
  "&&": "logical",
  "==": "compare",
  "!=": "compare",
  "<": "compare",
  "<=": "compare",
  ">": "compare",
  ">=": "compare",
} as const;

type Operator = keyof typeof LEVELS;

/** @hime5 fu4-expression-checker.test.parser.operators */
const OPERATORS = Rec.keys(LEVELS);

/** @hime5 fu4-expression-checker.test.parser.not-level */
const NOT = 4;

/** @hime5 fu4-expression-checker.test.parser.number-binding */
const NUMBER_BINDING = 5;

/** @hime5 fu4-expression-checker.test.parser.atom-level */
const ATOM = 6;

/** @hime5 fu4-expression-checker.test.parser.tree */
type Tree =
  | { readonly kind: "name"; readonly name: string }
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "not"; readonly of: Tree }
  | { readonly kind: "member"; readonly of: Tree; readonly name: string }
  | { readonly kind: "every"; readonly of: Tree }
  | { readonly kind: "index"; readonly of: Tree; readonly at: Tree }
  | { readonly kind: "call"; readonly name: string; readonly args: readonly Tree[] }
  | {
      readonly kind: "pair";
      readonly operator: Operator;
      readonly left: Tree;
      readonly right: Tree;
    };

/** @hime5 fu4-expression-checker.test.parser.printed */
interface Printed {
  readonly text: string;
  readonly level: number;
}

const atom = (text: string): Printed => ({ text, level: ATOM });

const within = (least: number, { text, level }: Printed): string => {
  if (level < least) {
    return `(${text})`;
  }
  return text;
};

const printed: (tree: Tree) => Printed = Match.type<Tree>().pipe(
  Match.discriminatorsExhaustive("kind")({
    name: ({ name }) => atom(name),
    text: ({ text }) => atom(`'${Str.replaceAll("'", "''")(text)}'`),
    number: ({ value }) => ({ text: String(value), level: NUMBER_BINDING }),
    not: ({ of }) => ({ text: `!${within(NOT, printed(of))}`, level: NOT }),
    member: ({ of, name }) => atom(`${within(ATOM, printed(of))}.${name}`),
    every: ({ of }) => atom(`${within(ATOM, printed(of))}.*`),
    index: ({ of, at }) => atom(`${within(ATOM, printed(of))}[${printed(at).text}]`),
    call: ({ name, args }) => {
      const texts = pipe(
        args,
        Arr.map((arg) => printed(arg).text),
      );
      return atom(`${name}(${Arr.join(texts, ", ")})`);
    },
    pair: ({ operator, left, right }) => {
      const level = LEVELS[operator];
      const first = within(level + TIGHTER, printed(left));
      return { text: `${first} ${operator} ${within(level, printed(right))}`, level };
    },
  }),
);

const shapeOf: (tree: Tree) => object = Match.type<Tree>().pipe(
  Match.discriminatorsExhaustive("kind")({
    name: ({ name }): object => ({ type: "variable", name: Str.toLowerCase(name) }),
    text: ({ text }): object => ({ type: "string", value: text }),
    number: (): object => ({ type: "int" }),
    not: ({ of }): object => ({ type: "not", operand: shapeOf(of) }),
    member: ({ of, name }): object => ({
      type: "object-deref",
      receiver: shapeOf(of),
      property: Str.toLowerCase(name),
    }),
    every: ({ of }): object => ({ type: "array-deref", receiver: shapeOf(of) }),
    index: ({ of, at }): object => ({ type: "index", operand: shapeOf(of), index: shapeOf(at) }),
    call: ({ name, args }): object => ({
      type: "call",
      callee: name,
      args: pipe(args, Arr.map(shapeOf)),
    }),
    pair: ({ operator, left, right }): object => ({
      type: NODE_TYPES[operator],
      op: operator,
      left: shapeOf(left),
      right: shapeOf(right),
    }),
  }),
);

/** @hime5 fu4-expression-checker.test.parser.token-fields */
const TOKEN_FIELDS: readonly string[] = ["token", "end"];

const withoutTokens = (value: unknown): unknown => {
  if (Arr.isArray(value)) {
    return pipe(value, Arr.map(withoutTokens));
  }
  if (Predicate.isObject(value)) {
    return pipe(
      value,
      Rec.filter((_field, name) => !Arr.contains(TOKEN_FIELDS, name)),
      Rec.map(withoutTokens),
    );
  }
  return value;
};

/** @hime5 fu4-expression-checker.test.parser.character-arbitrary */
const character = constantFrom("x", "'", " ", "}");

/** @hime5 fu4-expression-checker.test.parser.tree-arbitrary */
const trees: Arbitrary<Tree> = letrec<{ readonly tree: Tree }>((tie) => {
  const nested = tie("tree");
  const args = array(nested, { maxLength: 2 });
  return {
    tree: oneof(
      { maxDepth: 4, withCrossShrink: true },
      record({ kind: constant("name"), name: constantFrom("ab", "Github", "b_c-D1") }),
      record({ kind: constant("text"), text: string({ maxLength: 4, unit: character }) }),
      record({ kind: constant("number"), value: nat({ max: INT32_MAX }) }),
      record({ kind: constant("not"), of: nested }),
      record({ kind: constant("member"), of: nested, name: constantFrom("event", "Head_Ref") }),
      record({ kind: constant("every"), of: nested }),
      record({ kind: constant("index"), of: nested, at: nested }),
      record({ kind: constant("call"), name: constantFrom("contains", "fromJSON"), args }),
      record({
        kind: constant("pair"),
        operator: constantFrom(...OPERATORS),
        left: nested,
        right: nested,
      }),
    ),
  };
}).tree;

oracleProperty<Tree, readonly Observation[]>({
  id: "fu4-rules.expression.parser",
  owns: ["src/syntax/parser.ts#parse"],
  law: {
    statement:
      "parse reads an expression up to its end marker into the tree that it was written from: a dereference binds tighter than !, ! tighter than a comparison, a comparison tighter than &&, and && tighter than ||. Operators of one kind group to the right, names of variables and properties are lower case, and the offset is just past the end marker.",
    authority: "ExprParser of actionlint",
    limits: "Integers within 32 bits, and no floats, null, true or false.",
  },
  histories: { arbitrary: trees, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: (tree) => [
    { checkpoint: "tree", value: shapeOf(tree) },
    { checkpoint: "offset", value: `${printed(tree).text} }}`.length },
  ],
  driver: (tree, observe) => {
    const { result, offset } = parse(`${printed(tree).text} }} b`);
    observe("tree", pipe(result, Result.merge, withoutTokens));
    observe("offset", offset);
  },
  check: (_tree, observations, expected) =>
    differs("tree", "tree and offset", observations, expected) ?? pass,
});

/** @hime5 fu4-expression-checker.test.parser.tokens */
const TOKENS: Readonly<Record<string, string>> = {
  ab: "IDENT",
  "'x'": "STRING",
  "1": "INTEGER",
  "1.5": "FLOAT",
  ")": ")",
  ",": ",",
  "]": "]",
};

/** @hime5 fu4-expression-checker.test.parser.fault */
type Fault =
  | { readonly kind: "leftover"; readonly rest: readonly string[] }
  | { readonly kind: "unfinished"; readonly of: Tree }
  | { readonly kind: "overflow"; readonly value: number }
  | { readonly kind: "digit"; readonly value: number };

/** @hime5 fu4-expression-checker.test.parser.mistake */
interface Mistake {
  readonly source: string;
  readonly message: string;
  readonly marked: string;
}

const mistakeOf: (fault: Fault) => Mistake = Match.type<Fault>().pipe(
  Match.discriminatorsExhaustive("kind")({
    leftover: ({ rest }) => {
      const names = pipe(
        rest,
        Arr.map((token) => `"${TOKENS[token] ?? ""}"`),
        Arr.join(", "),
      );
      return {
        source: `ab ${Arr.join(rest, " ")} }}`,
        message: `parser did not reach end of input after parsing the expression. ${String(rest.length)} remaining token(s) in the input: ${names}`,
        marked: Arr.join(rest, " "),
      };
    },
    unfinished: ({ of }) => ({
      source: `${printed(of).text} ==`,
      message: "unexpected EOF while lexing expression",
      marked: "",
    }),
    overflow: ({ value }) => ({
      source: `${String(value)} }}`,
      message: `parsing invalid integer literal "${String(value)}": strconv.ParseInt: parsing "${String(value)}": value out of range`,
      marked: String(value),
    }),
    digit: ({ value }) => ({
      source: `ab.${String(value)} }}`,
      message: `unexpected token "INTEGER" while parsing object property dereference like 'a.b' or array element dereference like 'a.*'. expecting "IDENT", "*"`,
      marked: String(value),
    }),
  }),
);

/** @hime5 fu4-expression-checker.test.parser.token-arbitrary */
const token = constantFrom(...Rec.keys(TOKENS));

/** @hime5 fu4-expression-checker.test.parser.overflow-arbitrary */
const overflow = integer({ min: INT32_OVERFLOW, max: Number.MAX_SAFE_INTEGER });

/** @hime5 fu4-expression-checker.test.parser.fault-arbitrary */
const faults: Arbitrary<Fault> = oneof(
  record({ kind: constant("leftover"), rest: array(token, { minLength: 1, maxLength: 4 }) }),
  record({ kind: constant("unfinished"), of: trees }),
  record({ kind: constant("overflow"), value: overflow }),
  record({ kind: constant("digit"), value: nat({ max: 99 }) }),
);

oracleProperty<Fault, readonly Observation[]>({
  id: "fu4-rules.expression.parser-messages",
  owns: ["src/syntax/parser.ts#parse"],
  law: {
    statement:
      "parse names and marks the tokens that are left after the expression, the end of the input before the end marker rather than the token missing there, an integer past 32 bits, and a token that cannot follow a dot, naming the ones that can.",
    authority: "ExprParser of actionlint",
    limits: "One mistake in one expression.",
  },
  histories: { arbitrary: faults, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: (fault) => {
    const { message, marked } = mistakeOf(fault);
    return [
      { checkpoint: "message", value: message },
      { checkpoint: "marked", value: marked },
    ];
  },
  driver: (fault, observe) => {
    const { source } = mistakeOf(fault);
    const mistakes = pipe(parse(source).result, Result.getFailure, Option.toArray);
    for (const { message, column, length } of mistakes) {
      observe("message", message);
      observe(
        "marked",
        Str.slice(column - COLUMNS_FROM_ONE, column - COLUMNS_FROM_ONE + length)(source),
      );
    }
  },
  check: (_fault, observations, expected) =>
    differs("message", "wording and mark", observations, expected) ?? pass,
});

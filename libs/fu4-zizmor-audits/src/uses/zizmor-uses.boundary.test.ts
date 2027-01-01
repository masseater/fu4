import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AS_RECORDED, verdictOf, zizmorUnits } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { parseUses } from "@r_masseater/fu4-zizmor-documents/uses";
import { Array as Arr, Effect, ManagedRuntime, Schema, Option, Order, Result, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { parsePattern, patternKey, patternMatches, urlRef, usesRef } from "./reference.ts";
import type { UsesPattern } from "./reference.ts";
import {
  commentVersionOf,
  isAtLeast,
  isBefore,
  parseVersion,
  ratchetVersionOf,
} from "./version.ts";
import type { Version } from "./version.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.id */
const id = Schema.String;

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.pattern-schema */
const PatternSchema = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("exact-with-ref"),
    owner: Schema.String,
    repo: Schema.String,
    subpath: Schema.NullOr(Schema.String),
    gitRef: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("exact-path"),
    owner: Schema.String,
    repo: Schema.String,
    subpath: Schema.String,
  }),
  Schema.Struct({ type: Schema.Literal("exact-repo"), owner: Schema.String, repo: Schema.String }),
  Schema.Struct({ type: Schema.Literal("in-repo"), owner: Schema.String, repo: Schema.String }),
  Schema.Struct({ type: Schema.Literal("in-owner"), owner: Schema.String }),
  Schema.Struct({ type: Schema.Literal("any") }),
]);

type RecordedPattern = typeof PatternSchema.Type;

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.patterns */
const Patterns = Schema.Array(PatternSchema);

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.pattern-parse-case */
const PatternParseCase = Schema.Struct({
  id,
  input: Schema.String,
  result: Schema.NullOr(PatternSchema),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.pattern-order-case */
const PatternOrderCase = Schema.Struct({ id, input: Patterns, output: Patterns });

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.url-case */
const UrlCase = Schema.Struct({
  id,
  url: Schema.String,
  gitRef: Schema.String,
  pattern: PatternSchema,
  result: Schema.Boolean,
});

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.uses-case */
const UsesCase = Schema.Struct({
  id,
  uses: Schema.String,
  pattern: PatternSchema,
  result: Schema.Boolean,
});

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.parsed-version */
const ParsedVersion = Schema.Struct({ major: Schema.Int, minor: Schema.Int, patch: Schema.Int });

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.capture */
const Capture = Schema.Struct({
  id,
  comment: Schema.String,
  capture: Schema.NullOr(Schema.String),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.parse-case */
const ParseCase = Schema.Struct({ id, input: Schema.String, result: Schema.NullOr(ParsedVersion) });

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.compare-case */
const CompareCase = Schema.Struct({
  id,
  lhs: Schema.String,
  rhs: Schema.String,
  ordering: Schema.Literals(["Less", "Equal", "Greater"]),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    usesPatternParse: Schema.Array(PatternParseCase),
    usesPatternOrder: Schema.Array(PatternOrderCase),
    usesPatternMatchesUrl: Schema.Array(UrlCase),
    usesPatternMatchesUses: Schema.Array(UsesCase),
    versionComment: Schema.Array(Capture),
    ratchetComment: Schema.Array(Capture),
    versionParse: Schema.Array(ParseCase),
    versionCompare: Schema.Array(CompareCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

type Case<Kind extends keyof Units> = Units[Kind][number];

const patternOf = (pattern: RecordedPattern): UsesPattern => {
  if (pattern.type === "exact-with-ref") {
    return { ...pattern, subpath: Option.fromNullishOr(pattern.subpath) };
  }
  return pattern;
};

const patternJson = (pattern: UsesPattern): unknown => {
  if (pattern.type === "exact-with-ref") {
    return { ...pattern, subpath: Option.getOrNull(pattern.subpath) };
  }
  return pattern;
};

const remoteOf = (
  text: string,
): { href: string; protocol: string; hostname: string; pathname: string } => {
  const url = new URL(text);
  return { href: url.href, protocol: url.protocol, hostname: url.hostname, pathname: url.pathname };
};

const patternOrder = Order.mapInput(
  Order.Tuple([Order.Number, Order.Array(Order.String)]),
  patternKey,
);

const parsedPattern = (found: Case<"usesPatternParse">): Outcome => ({
  id: found.id,
  want: found.result,
  have: pipe(
    Result.getSuccess(parsePattern(found.input)),
    Option.map(patternJson),
    Option.getOrNull,
  ),
});

const ordered = (found: Case<"usesPatternOrder">): Outcome => {
  const patterns = pipe(found.input, Arr.map(patternOf));
  return {
    id: found.id,
    want: found.output,
    have: pipe(Arr.sort(patterns, patternOrder), Arr.map(patternJson)),
  };
};

const urlMatched = (found: Case<"usesPatternMatchesUrl">): Outcome => {
  const ref = urlRef(remoteOf(found.url))(found.gitRef);
  return { id: found.id, want: found.result, have: patternMatches(patternOf(found.pattern))(ref) };
};

const versionJson = (version: Version): unknown => ({
  major: version.major,
  minor: version.minor,
  patch: version.patch,
});

const orderingOf = (lhs: Version, rhs: Version): string => {
  if (isBefore(rhs)(lhs)) {
    return "Less";
  }
  if (isAtLeast(lhs)(rhs)) {
    return "Equal";
  }
  return "Greater";
};

const captured =
  (capture: (raw: string) => Option.Option<string>) =>
  (found: Case<"versionComment">): Outcome => ({
    id: found.id,
    want: found.capture,
    have: Option.getOrNull(capture(found.comment)),
  });

const parsed = (found: Case<"versionParse">): Outcome => ({
  id: found.id,
  want: found.result,
  have: pipe(parseVersion(found.input), Option.map(versionJson), Option.getOrNull),
});

const compared = (found: Case<"versionCompare">): Outcome => ({
  id: found.id,
  want: found.ordering,
  have: pipe(
    Option.all([parseVersion(found.lhs), parseVersion(found.rhs)]),
    Option.map(([lhs, rhs]) => orderingOf(lhs, rhs)),
    Option.getOrNull,
  ),
});

const usesMatched = (found: Case<"usesPatternMatchesUses">): Outcome => ({
  id: found.id,
  want: found.result,
  have: pipe(
    Result.getSuccess(parseUses(found.uses)),
    Option.filter((uses) => uses.type === "repository"),
    Option.match({
      onNone: () => "unparsed",
      onSome: (uses) => patternMatches(patternOf(found.pattern))(usesRef(uses)),
    }),
  ),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-uses.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for uses patterns and the versions beside them", () =>
  Effect.gen(function* matchesZizmorUses() {
    const units = yield* recorded;
    const outcomes = [
      ...pipe(units.usesPatternParse, Arr.map(parsedPattern)),
      ...pipe(units.usesPatternOrder, Arr.map(ordered)),
      ...pipe(units.usesPatternMatchesUrl, Arr.map(urlMatched)),
      ...pipe(units.usesPatternMatchesUses, Arr.map(usesMatched)),
      ...pipe(units.versionComment, Arr.map(captured(commentVersionOf))),
      ...pipe(units.ratchetComment, Arr.map(captured(ratchetVersionOf))),
      ...pipe(units.versionParse, Arr.map(parsed)),
      ...pipe(units.versionCompare, Arr.map(compared)),
    ];

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));

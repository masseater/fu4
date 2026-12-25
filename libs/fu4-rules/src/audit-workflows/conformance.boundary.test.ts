import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { lintText } from "@r_masseater/fu4";
import {
  Array as Arr,
  Effect,
  FileSystem,
  ManagedRuntime,
  Option,
  Order,
  Path,
  Record as Rec,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { afterAll, expect, test } from "vite-plus/test";
import { parse } from "yaml";

import { INPUT_KIND, definePlugin, defineRule } from "#/fu4.ts";
import type { Fu4Config, InputKind, Plugin, Rule, RuleContext } from "#/fu4.ts";

import { AUDITS } from "./concerns/index.ts";
import { inputOf } from "./input.ts";
import { findingsOf } from "./run.ts";
import { settingsOf } from "./settings.ts";

type Audit = (typeof AUDITS)[number];

type AuditInput = Option.Option.Value<ReturnType<ReturnType<ReturnType<typeof inputOf>>>>;

type ZizmorSettings = Result.Result.Success<ReturnType<ReturnType<typeof settingsOf>>>;

type Finding = Effect.Success<ReturnType<ReturnType<typeof findingsOf>>>[number];

/** @hime5 fu4-rules.test.conformance.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 fu4-rules.test.conformance.start */
const START = 0;

/** @hime5 fu4-rules.test.conformance.one-based */
const ONE_BASED = 1;

/** @hime5 fu4-rules.test.conformance.first */
const FIRST = 1;

const pathBase = (path: string): string =>
  Option.match(Str.lastIndexOf("/")(path), {
    onNone: () => path,
    onSome: (index) => Str.slice(index + ONE_BASED)(path),
  });

const pathParent = (path: string): string =>
  Option.match(Str.lastIndexOf("/")(path), {
    onNone: () => "",
    onSome: (index) => Str.slice(START, index)(path),
  });

const kindOf = (path: string): InputKind => {
  const base = pathBase(path);
  if (Str.endsWith(".github/workflows")(pathParent(path))) {
    return "workflow";
  }
  if (base === "action.yml" || base === "action.yaml") {
    return "action";
  }
  if (base === "dependabot.yml" || base === "dependabot.yaml") {
    return "dependabot";
  }
  if (Str.startsWith(".pre-commit-")(base)) {
    return "pre-commit";
  }
  return "workflow";
};

/** @hime5 fu4-rules.test.conformance.expected-finding */
const ExpectedFinding = Schema.Struct({
  ident: Schema.String,
  line: Schema.Finite,
  column: Schema.Finite,
  annotation: Schema.String,
  severity: Schema.String,
  confidence: Schema.String,
  persona: Schema.String,
});

type Expected = typeof ExpectedFinding.Type;

/** @hime5 fu4-rules.test.conformance.message */
const ProbeMessage = Schema.fromJsonString(
  Schema.Struct({ index: Schema.Finite, offset: Schema.Finite, finding: ExpectedFinding }),
);

const probedOf = (message: string): typeof ProbeMessage.Type =>
  Result.getOrThrow(Schema.decodeResult(ProbeMessage)(message));

const primaryLocation = (found: Finding): Finding["locations"][number] =>
  Option.getOrThrow(Arr.findFirst(found.locations, (each) => each.symbolic.kind === "primary"));

const rendered = (found: Finding): Expected => {
  const location = primaryLocation(found);
  return {
    ident: found.ident,
    line: location.concrete.start.row + ONE_BASED,
    column: location.concrete.start.column + ONE_BASED,
    annotation: location.symbolic.annotation,
    severity: Str.capitalize(found.severity),
    confidence: Str.capitalize(found.confidence),
    persona: Str.capitalize(found.persona),
  };
};

const messageOf = (found: Finding, index: number): string =>
  Result.getOrThrow(
    Schema.encodeResult(ProbeMessage)({
      index,
      offset: primaryLocation(found).concrete.startOffset,
      finding: rendered(found),
    }),
  );

const reportedIn =
  (context: RuleContext) =>
  (findings: readonly Finding[]): void => {
    for (const [index, found] of findings.entries()) {
      context.report({ line: FIRST, column: FIRST, message: messageOf(found, index) });
    }
  };

const reportAll =
  (context: RuleContext, audit: Audit, settings: ZizmorSettings) =>
  (input: AuditInput): Effect.Effect<void> =>
    findingsOf(audit)({
      input,
      settings,
      project: context.project,
      parseScript: context.parseScript,
      github: Option.none(),
    }).pipe(Effect.map(reportedIn(context)));

/** @hime5 fu4-rules.test.conformance.known-audits */
const KNOWN_AUDITS = pipe(
  AUDITS,
  Arr.map((audit) => audit.ident),
);

const probeOf = (audit: Audit): Rule =>
  defineRule({
    meta: {
      description: `Reports everything ${audit.ident} finds`,
      kinds: Rec.values(INPUT_KIND),
      readsOtherFiles: audit.readsOtherFiles ?? false,
    },
    check: (context) =>
      Result.match(settingsOf(KNOWN_AUDITS)(context.settings), {
        onFailure: () => Effect.void,
        onSuccess: (settings) =>
          Effect.forEach(
            Option.toArray(inputOf(context.kind)(context.filename)(context.source)),
            reportAll(context, audit, settings),
            SEQUENTIAL,
          ).pipe(Effect.asVoid),
      }),
  });

/** @hime5 fu4-rules.test.conformance.plugin */
const probe: Plugin = definePlugin({
  rules: Rec.fromIterableWith(AUDITS, (audit) => [audit.ident, probeOf(audit)]),
});

const enabled = (ident: string): readonly [string, "error"] => [`probe/${ident}`, "error"];

const probing = (zizmor: Readonly<Record<string, unknown>>): Fu4Config => ({
  plugins: { probe },
  rules: Rec.fromIterableWith(KNOWN_AUDITS, enabled),
  settings: { zizmor: { ...zizmor, online: false } },
});

/** @hime5 fu4-rules.test.conformance.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.conformance.fixtures */
const FIXTURES = "fixtures";

/** @hime5 fu4-rules.test.conformance.ported */
const PORTED = new Set(
  pipe(
    AUDITS,
    Arr.map((audit) => audit.ident),
  ),
);

/** @hime5 fu4-rules.test.conformance.case */
const Case = Schema.Struct({
  input: Schema.String,
  config: Schema.NullOr(Schema.String),
  findings: Schema.Array(ExpectedFinding),
});

/** @hime5 fu4-rules.test.conformance.expected-json */
const ExpectedJson = Schema.fromJsonString(ExpectedFinding);

const keyOf = (entry: Expected): string =>
  Result.getOrThrow(Schema.encodeResult(ExpectedJson)(entry));

const sorted = (entries: readonly Expected[]): readonly string[] =>
  Arr.sort(pipe(entries, Arr.map(keyOf)), Order.String);

/** @hime5 fu4-rules.test.conformance.rules-file */
const RulesFile = Schema.Struct({ rules: Schema.optional(Schema.Unknown) });

const rulesOf = (text: Option.Option<string>): Option.Option<unknown> =>
  pipe(
    text,
    Option.map(parse),
    Option.flatMap(Schema.decodeUnknownOption(RulesFile)),
    Option.flatMap((file) => Option.fromNullishOr(file.rules)),
  );

const configOf = (rules: Option.Option<unknown>): Fu4Config =>
  probing({
    ...Option.match(rules, { onNone: () => ({}), onSome: (value) => ({ rules: value }) }),
    persona: "auditor",
  });

const compare = Effect.fn(function* compare(inputs: string, entry: typeof Case.Type) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(inputs, entry.input));
  const config = yield* Option.fromNullishOr(entry.config).pipe(
    Option.map((file) => fileSystem.readFileString(path.join(inputs, file))),
    Effect.transposeOption,
  );
  const found = yield* lintText({
    root: inputs,
    path: entry.input,
    kind: kindOf(entry.input),
    text,
    config: pipe(config, rulesOf, configOf),
  });
  const have = pipe(
    found,
    Arr.map((diagnostic) => probedOf(diagnostic.message).finding),
  );
  const want = pipe(
    entry.findings,
    Arr.filter((each) => PORTED.has(each.ident)),
  );
  return { input: entry.input, want: sorted(want), have: sorted(have) };
});

const differs = (outcome: {
  readonly want: readonly string[];
  readonly have: readonly string[];
}): boolean => !Arr.makeEquivalence(Str.Equivalence)(outcome.want, outcome.have);

test("matches zizmor on its recorded corpus", () =>
  Effect.gen(function* corpus() {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = yield* path.fromFileUrl(new URL(import.meta.url));
    const base = path.join(path.dirname(file), FIXTURES);
    const raw = yield* fileSystem.readFileString(path.join(base, "expected.json"));
    const cases = yield* Schema.decodeEffect(Case.pipe(Schema.Array, Schema.fromJsonString))(raw);
    const inputs = path.join(base, "inputs");
    const outcomes = yield* Effect.forEach(cases, (entry) => compare(inputs, entry), SEQUENTIAL);

    expect(pipe(outcomes, Arr.filter(differs))).toStrictEqual([]);
  }).pipe(services.runPromise));

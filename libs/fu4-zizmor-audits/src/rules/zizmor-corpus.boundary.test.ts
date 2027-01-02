import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { definePlugin, defineRule, fu4 } from "@r_masseater/fu4";
import {
  AS_RECORDED,
  casesIn,
  firstGroup,
  fixtureText,
  isAuditable,
  knownIds,
  placeOf,
  rulesIn,
  verdictOf,
} from "@r_masseater/fu4-upstream-cases/cases";
import type {
  FixedFile,
  Invocation,
  Outcome,
  SnapshotCase,
} from "@r_masseater/fu4-upstream-cases/cases";
import { inputOf } from "@r_masseater/fu4-zizmor-documents/input";
import { testRepository } from "@r_masseater/vpa-lintframe/testing";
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

import { findingsOf } from "#/auditing/index.ts";
import { settingsOf } from "#/config/index.ts";

import { AUDITS } from "./rules.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.node-runtime */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.inputs-directory */
const INPUTS = "../fixtures/inputs";

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.sequential */
const SEQUENTIAL = { concurrency: 1 } as const;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.minimum-cases */
const MINIMUM_CASES = 280;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.one-based */
const ONE_BASED = 1;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.start-index */
const START = 0;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.hunk-pattern */
const HUNK = /^(?<indent> *)@@ -(?<start>\d+)/mu;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.added-line */
const ADDED_LINE = "+";

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.removed-line */
const REMOVED_LINE = "-";

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.following-line */
const FOLLOWING_LINE = 1;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.zizmor-audit-dir */
const ZIZMOR_TESTS = "../fixtures/zizmor-tests/audit";

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.known-failures-file */
const KNOWN = "../fixtures/zizmor-tests-known-failures.txt";

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.hidden-elsewhere-file */
const HIDDEN_ELSEWHERE = "../fixtures/zizmor-hidden-elsewhere.txt";

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.persona-flag */
const PERSONA = /^--persona=(?<value>\w+)$/u;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.min-severity-flag */
const MIN_SEVERITY = /^--min-severity=(?<value>\w+)$/u;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.min-confidence-flag */
const MIN_CONFIDENCE = /^--min-confidence=(?<value>\w+)$/u;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.handled-flags */
const HANDLED = [PERSONA, MIN_SEVERITY, MIN_CONFIDENCE];

const valueOf =
  (pattern: RegExp) =>
  (args: readonly string[]): Option.Option<string> =>
    pipe(
      args,
      Arr.findFirst((arg) =>
        pipe(
          Option.fromNullishOr(pattern.exec(arg)),
          Option.flatMapNullishOr((match) => match.groups),
          Option.flatMapNullishOr((groups) => groups["value"]),
        ),
      ),
    );

const personaOf = (args: readonly string[]): string => {
  if (Arr.contains(args, "--pedantic")) {
    return "pedantic";
  }
  return Option.getOrElse(valueOf(PERSONA)(args), () => "regular");
};

const unhandledArgs = (args: readonly string[]): readonly string[] =>
  pipe(
    args,
    Arr.filter(
      (arg) =>
        arg !== "--pedantic" &&
        !pipe(
          HANDLED,
          Arr.some((pattern) => pattern.test(arg)),
        ),
    ),
  );

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.file-start */
const FILE_START = 1;

type Fu4Config = ReturnType<typeof fu4>["settings"]["Type"];

type Rule = Parameters<typeof defineRule>[0];

type RuleContext = Parameters<Rule["check"]>[0];

type Audit = (typeof AUDITS)[number];

type AuditInput = Result.Result.Success<ReturnType<ReturnType<ReturnType<typeof inputOf>>>>;

type ZizmorSettings = Result.Result.Success<ReturnType<ReturnType<typeof settingsOf>>>;

type Finding = Effect.Success<ReturnType<ReturnType<typeof findingsOf>>>[number];

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.expected-finding */
const ExpectedFinding = Schema.Struct({
  ident: Schema.String,
  line: Schema.Finite,
  column: Schema.Finite,
  annotation: Schema.String,
});

type Expected = typeof ExpectedFinding.Type;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.message */
const ProbeMessage = Schema.fromJsonString(
  Schema.Struct({ index: Schema.Finite, offset: Schema.Finite, finding: ExpectedFinding }),
);

const probedOf = (message: string): typeof ProbeMessage.Type =>
  Result.getOrThrow(Schema.decodeResult(ProbeMessage)(message));

const rendered = ({ ident, location }: Finding): Expected => ({
  ident,
  line: location.concrete.start.row + ONE_BASED,
  column: location.concrete.start.column + ONE_BASED,
  annotation: location.symbolic.annotation,
});

const messageOf = (found: Finding, index: number): string =>
  Result.getOrThrow(
    Schema.encodeResult(ProbeMessage)({
      index,
      offset: found.location.concrete.startOffset,
      finding: rendered(found),
    }),
  );

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.ignore-comment-pattern */
const IGNORE_COMMENT = /# zizmor: ignore\[(?<rules>.+)\](?:\s|$)/u;

const ignoredIn = (comment: string): readonly string[] =>
  Option.match(firstGroup(IGNORE_COMMENT, comment, "rules"), {
    onNone: () => [],
    onSome: (rules) => pipe(Str.split(",")(rules), Arr.map(Str.trim)),
  });

const coveredLines = (
  text: string,
  { start, end }: Finding["location"]["concrete"],
): readonly string[] =>
  pipe(Str.split("\n")(text), Arr.drop(start.row), Arr.take(end.row - start.row + ONE_BASED));

const hidesByComment =
  (text: string) =>
  ({ ident, location }: Finding): boolean =>
    pipe(
      coveredLines(text, location.concrete),
      Arr.some((line) => Arr.contains(ignoredIn(line), ident)),
    );

const reportedIn =
  (context: RuleContext) =>
  (findings: readonly Finding[]): void => {
    const hidden = hidesByComment(context.source.text);
    const shown = pipe(
      findings,
      Arr.filter((each) => !hidden(each)),
    );
    for (const [index, found] of shown.entries()) {
      context.report({
        line: FILE_START,
        column: FILE_START,
        message: messageOf(found, index),
        ...Option.match(found.fix, { onNone: () => ({}), onSome: (fix) => ({ fix }) }),
      });
    }
  };

const reportAll =
  (context: RuleContext, audit: Audit, settings: ZizmorSettings) =>
  (input: AuditInput): Effect.Effect<void> =>
    findingsOf(audit)({
      input,
      config: settings.config,
      project: context.project,
      parseScript: context.parseScript,
      github: Option.none(),
    }).pipe(Effect.map(reportedIn(context)), Effect.orDie);

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.known-audits */
const KNOWN_AUDITS = pipe(
  AUDITS,
  Arr.map((audit) => audit.ident),
);

const settingsIn = ({ settings }: RuleContext): ZizmorSettings =>
  Result.getOrThrowWith(settingsOf(KNOWN_AUDITS)(settings), (reason) => new Error(reason));

const probeOf = (audit: Audit): Rule =>
  defineRule({
    meta: {
      description: `Reports everything ${audit.ident} finds`,
      kinds: ["workflow", "action", "dependabot", "pre-commit"],
      readsOtherFiles: audit.readsOtherFiles ?? false,
    },
    check: (context) => {
      const settings = settingsIn(context);
      return pipe(
        inputOf(context.kind)(context.filename)(context.source),
        Result.getSuccess,
        Option.toArray,
        Effect.forEach(reportAll(context, audit, settings), SEQUENTIAL),
        Effect.asVoid,
      );
    },
  });

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.plugin */
const probe = definePlugin({
  rules: Rec.fromIterableWith(AUDITS, (audit) => [audit.ident, probeOf(audit)]),
});

const enabled = (ident: string): readonly [string, "error"] => [`zizmor/${ident}`, "error"];

const probing = (settings: Readonly<Record<string, unknown>>): Fu4Config => ({
  plugins: { zizmor: probe },
  rules: Rec.fromIterableWith(KNOWN_AUDITS, enabled),
  settings: { zizmor: settings },
});

type Repository = Effect.Success<ReturnType<typeof testRepository<Fu4Config>>>;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.diagnostic */
type Diagnostic = Effect.Success<ReturnType<Repository["lint"]>>[number];

const configOf = (text: Option.Option<string>): Fu4Config =>
  pipe(
    rulesIn(text),
    Option.match({ onNone: () => ({}), onSome: (rules) => ({ rules }) }),
    probing,
  );

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.personas-from-the-strictest */
const PERSONAS = ["auditor", "pedantic", "regular"];

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.levels-from-the-lowest */
const LOWEST_FIRST = ["informational", "low", "medium", "high"];

const isAtLeast = (order: readonly string[], wanted: string, given: string): boolean =>
  order.indexOf(Str.toLowerCase(given)) >= order.indexOf(wanted);

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.zizmor-levels */
const Levels = Schema.Struct({
  severity: Schema.String,
  confidence: Schema.String,
  persona: Schema.String,
});

const shownWith =
  (args: readonly string[]) =>
  ({ persona, severity, confidence }: typeof Levels.Type): boolean =>
    isAtLeast(PERSONAS, personaOf(args), persona) &&
    Option.match(valueOf(MIN_SEVERITY)(args), {
      onNone: () => true,
      onSome: (wanted) => isAtLeast(LOWEST_FIRST, wanted, severity),
    }) &&
    Option.match(valueOf(MIN_CONFIDENCE)(args), {
      onNone: () => true,
      onSome: (wanted) => isAtLeast(LOWEST_FIRST, wanted, confidence),
    });

const filesUnder = Effect.fn(function* filesUnder(root: string, input: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const full = path.join(root, input);
  const info = yield* fileSystem.stat(full);
  if (info.type !== "Directory") {
    return [{ file: input, shown: "" }];
  }
  const entries = yield* fileSystem.readDirectory(full, { recursive: true });
  return pipe(
    Arr.sort(entries, Str.Order),
    Arr.filter(isAuditable),
    Arr.map((entry) => ({ file: path.join(input, entry), shown: entry })),
  );
});

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.target */
interface Target {
  readonly file: string;
  readonly shown: string;
}

const printedColumn = (text: string, offset: number): number => {
  const before = pipe(text, Str.slice(START, offset), Str.split("\n"), Arr.lastNonEmpty);
  return Arr.fromIterable(before).length + ONE_BASED;
};

const hiddenKey = (input: string, { line, ident }: Expected): string =>
  `${input}:${String(line)} ${ident}`;

const lintedAs =
  ({ write, lint }: Repository, config: Fu4Config) =>
  (file: string, text: string): ReturnType<Repository["lint"]> => {
    const place = placeOf(file);
    return write({ [place]: text }).pipe(Effect.andThen(lint(config, [place])));
  };

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.levels-of */
type LevelsOf = (input: string, finding: Expected) => Option.Option<typeof Levels.Type>;

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.linted */
interface Linted {
  readonly levelsOf: LevelsOf;
  readonly root: string;
  readonly repository: Repository;
  readonly config: Fu4Config;
  readonly args: readonly string[];
  readonly hidden: readonly string[];
}

const lintTarget = Effect.fn(function* lintTarget(
  { root, repository, config, args, levelsOf, hidden }: Linted,
  target: Target,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, target.file));
  const found = yield* lintedAs(repository, config)(target.file, text);
  return pipe(
    found,
    Arr.map((diagnostic) => probedOf(diagnostic.message)),
    Arr.filter(({ finding }) => !Arr.contains(hidden, hiddenKey(target.file, finding))),
    Arr.filter(({ finding }) =>
      Option.match(levelsOf(target.file, finding), {
        onNone: () => true,
        onSome: shownWith(args),
      }),
    ),
    Arr.map(({ finding, offset }) => {
      const column = printedColumn(text, offset);
      return `${target.shown}:${String(finding.line)}:${String(column)} ${finding.ident}`;
    }),
  );
});

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.patch */
interface Patch {
  readonly at: number;
  readonly written: readonly string[];
}

const patchedBy =
  (before: readonly string[]) =>
  ({ at, written }: Patch, line: string): Patch => {
    const until = (end: number): readonly string[] => [...written, ...before.slice(at, end)];
    const hunk = firstGroup(HUNK, line, "start");
    if (Option.isSome(hunk)) {
      const start = Number(hunk.value) - ONE_BASED;
      return { at: start, written: until(start) };
    }
    if (Str.startsWith(ADDED_LINE)(line)) {
      return { at, written: [...written, Str.slice(ADDED_LINE.length)(line)] };
    }
    if (Str.startsWith(REMOVED_LINE)(line)) {
      return { at: at + FOLLOWING_LINE, written };
    }
    return { at: at + FOLLOWING_LINE, written: until(at + FOLLOWING_LINE) };
  };

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.unpatched */
const UNPATCHED: Patch = { at: START, written: [] };

const patched = ({ before, diff }: FixedFile): readonly string[] => {
  const lines = Str.split("\n")(before);
  const indent = Option.getOrElse(firstGroup(HUNK, diff, "indent"), () => "").length;
  const changes = pipe(Str.split("\n")(diff), Arr.map(Str.slice(indent)));
  const { at, written } = Arr.reduce(changes, UNPATCHED, patchedBy(lines));
  return [...written, ...lines.slice(at)];
};

type Fix = NonNullable<Diagnostic["fix"]>;

const fromTheEnd: Order.Order<Fix> = pipe(
  Order.Number,
  Order.mapInput(({ start }: Fix) => start),
  Order.flip,
);

const corrected = (written: string, { start, end, text }: Fix): string =>
  `${Str.slice(START, start)(written)}${text}${Str.slice(end)(written)}`;

const correctedBy = (text: string, found: readonly Diagnostic[]): string => {
  const fixes = pipe(
    found,
    Arr.flatMap(({ fix }) => Option.toArray(Option.fromNullishOr(fix))),
    Arr.sortBy(fromTheEnd),
  );
  return Arr.reduce(fixes, text, corrected);
};

const fixCase = Effect.fn(function* fixCase(repository: Repository, id: string, fixes: FixedFile) {
  const { path, before } = fixes;
  const found = yield* lintedAs(repository, probing({}))(path, before);
  return { id, want: patched(fixes), have: Str.split("\n")(correctedBy(before, found)) };
});

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.recorded */
interface Recorded {
  readonly repository: Repository;
  readonly root: string;
  readonly levelsOf: LevelsOf;
  readonly hidden: readonly string[];
}

const reasonsOf = (invocation: Invocation): readonly string[] => [
  ...invocation.unsupported,
  ...pipe(
    unhandledArgs(invocation.args),
    Arr.map((arg) => `arg ${arg}`),
  ),
];

const findingCase = Effect.fn(function* findingCase(
  { repository, root, levelsOf, hidden }: Recorded,
  entry: SnapshotCase,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const reasons = reasonsOf(entry.invocation);
  if (Arr.isReadonlyArrayNonEmpty(reasons)) {
    return { id: entry.id, want: entry.expected, have: [`not run: ${Arr.join(reasons, ", ")}`] };
  }
  const config = yield* Effect.transposeOption(
    pipe(
      entry.invocation.config,
      Option.map((file) => fileSystem.readFileString(path.join(root, file))),
    ),
  );
  const linted = {
    root,
    repository,
    config: configOf(config),
    args: entry.invocation.args,
    levelsOf,
    hidden,
  };
  const targets = yield* Effect.forEach(
    entry.invocation.inputs,
    (input) => filesUnder(root, input),
    SEQUENTIAL,
  );
  const found = yield* Effect.forEach(
    Arr.flatten(targets),
    (target) => lintTarget(linted, target),
    SEQUENTIAL,
  );
  return { id: entry.id, want: entry.expected, have: Arr.sort(Arr.flatten(found), Str.Order) };
});

const run =
  (recorded: Recorded) =>
  (entry: SnapshotCase): ReturnType<typeof findingCase> | ReturnType<typeof fixCase> =>
    Option.match(entry.fixes, {
      onNone: () => findingCase(recorded, entry),
      onSome: (fixes) => fixCase(recorded.repository, entry.id, fixes),
    });

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.recorded-corpus */
const CORPUS = "../fixtures/expected.json";

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.recorded-case */
const RecordedCase = Schema.Struct({
  input: Schema.String,
  config: Schema.NullOr(Schema.String),
  findings: Schema.Array(ExpectedFinding),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.levelled-case */
const LevelledCase = Schema.Struct({
  input: Schema.String,
  findings: Schema.Array(Schema.Struct({ ...ExpectedFinding.fields, ...Levels.fields })),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.recorded-finding */
const RecordedFinding = Schema.fromJsonString(ExpectedFinding);

const keyOf = (entry: Expected): string =>
  Result.getOrThrow(Schema.encodeResult(RecordedFinding)(entry));

const placeKey = (input: string, { ident, line, column, annotation }: Expected): string =>
  Arr.join([input, ident, String(line), String(column), annotation], " ");

const levelsIn = (raw: string): LevelsOf => {
  const cases = Result.getOrThrow(
    Schema.decodeResult(LevelledCase.pipe(Schema.Array, Schema.fromJsonString))(raw),
  );
  const levels = new Map(
    pipe(
      cases,
      Arr.flatMap(({ input, findings }) =>
        pipe(
          findings,
          Arr.map((found) => [placeKey(input, found), found] as const),
        ),
      ),
    ),
  );
  return (input, found) => Option.fromNullishOr(levels.get(placeKey(input, found)));
};

const recordedOutcome = Effect.fn(function* recordedOutcome(
  { repository, root, hidden }: Omit<Recorded, "levelsOf">,
  entry: typeof RecordedCase.Type,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, entry.input));
  const config = yield* Option.fromNullishOr(entry.config).pipe(
    Option.map((file) => fileSystem.readFileString(path.join(root, file))),
    Effect.transposeOption,
  );
  const found = yield* lintedAs(repository, configOf(config))(entry.input, text);
  const [shown, silenced] = pipe(
    found,
    Arr.map((diagnostic) => probedOf(diagnostic.message).finding),
    Arr.partition((finding) =>
      Result.liftPredicate(
        finding,
        (each) => !Arr.contains(hidden, hiddenKey(entry.input, each)),
        (each) => hiddenKey(entry.input, each),
      ),
    ),
  );
  const have = pipe(shown, Arr.map(keyOf));
  const want = pipe(
    entry.findings,
    Arr.filter(({ ident }) => Arr.contains(KNOWN_AUDITS, ident)),
    Arr.map(keyOf),
  );
  return {
    id: entry.input,
    want: Arr.sort(want, Str.Order),
    have: Arr.sort(have, Str.Order),
    silenced,
  } satisfies Outcome & { readonly silenced: readonly string[] };
});

const beside = Effect.fn(function* beside(name: string) {
  const path = yield* Path.Path;
  return yield* path.fromFileUrl(new URL(name, import.meta.url));
});

test("matches zizmor on its recorded corpus, apart from what a zizmor comment hides", () =>
  Effect.gen(function* corpus() {
    const raw = yield* fixtureText(import.meta.url, CORPUS);
    const hidden = yield* Effect.map(fixtureText(import.meta.url, HIDDEN_ELSEWHERE), knownIds);
    const cases = yield* Schema.decodeEffect(
      RecordedCase.pipe(Schema.Array, Schema.fromJsonString),
    )(raw);
    const repository = yield* testRepository(fu4(), {});
    const root = yield* beside(INPUTS);
    const recorded = { repository, root, hidden };
    const outcomes = yield* Effect.forEach(
      cases,
      (entry) => recordedOutcome(recorded, entry),
      SEQUENTIAL,
    );
    const silenced = new Set(
      pipe(
        outcomes,
        Arr.flatMap((outcome) => outcome.silenced),
      ),
    );

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
    expect(
      pipe(
        hidden,
        Arr.filter((key) => !silenced.has(key)),
      ),
    ).toStrictEqual([]);
  }).pipe(Effect.scoped, services.runPromise));

/** @hime5 fu4-zizmor-audits.test.zizmor-corpus.rust-extension */
const RUST = ".rs";

const casesOf = Effect.fn(function* casesOf(dir: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(dir);
  const names = Arr.sort(entries, Str.Order);
  const sources = yield* Effect.forEach(
    names,
    (name) =>
      Effect.map(fileSystem.readFileString(path.join(dir, name)), (source) =>
        casesIn(path.basename(name, RUST))(source),
      ),
    SEQUENTIAL,
  );
  return Arr.flatten(sources);
});

test("matches zizmor on its own integration tests, apart from what its own flags and comments hide", () =>
  Effect.gen(function* integration() {
    const [corpusText, knownText, hiddenText] = yield* Effect.all(
      [
        fixtureText(import.meta.url, CORPUS),
        fixtureText(import.meta.url, KNOWN),
        fixtureText(import.meta.url, HIDDEN_ELSEWHERE),
      ],
      SEQUENTIAL,
    );
    const directory = yield* beside(ZIZMOR_TESTS);
    const cases = yield* casesOf(directory);
    const repository = yield* testRepository(fu4(), {});
    const root = yield* beside(INPUTS);
    const outcomes = yield* Effect.forEach(
      cases,
      run({
        repository,
        root,
        levelsOf: levelsIn(corpusText),
        hidden: knownIds(hiddenText),
      }),
      SEQUENTIAL,
    );

    expect(cases.length).toBeGreaterThan(MINIMUM_CASES);
    expect(verdictOf(knownIds(knownText))(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(Effect.scoped, services.runPromise));

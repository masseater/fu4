import type { defineLinter } from "@r_masseater/vpa-lintframe";
import { Array as Arr, Cause, Effect, Option, Order, pipe } from "effect";

import type {
  Diagnostic,
  InputKind,
  Project,
  Report,
  Rule,
  RuleContext,
  ScriptLanguage,
  Source,
} from "#/config/index.ts";
import { failedWith } from "#/errors.ts";
import type { Fu4Error } from "#/errors.ts";
import { CLOSED } from "#/project.ts";

type ActiveRule<Given> = Omit<
  Effect.Success<ReturnType<ReturnType<typeof defineLinter>["resolve"]>>[number],
  "rule"
> &
  Readonly<{ rule: Given }>;

/**
 * @hime5 fu4.run.file-input
 * @stability experimental
 */
export interface FileInput {
  readonly path: string;
  readonly kind: InputKind;
  readonly source: Source;
  readonly rules: readonly ActiveRule<Rule>[];
  readonly settings: Readonly<Record<string, unknown>>;
  readonly project: Project;
  readonly parseScript: (language: ScriptLanguage, text: string) => Source;
  readonly parseYaml: (text: string) => Source;
}

/** @hime5 fu4.run.concurrent */
const CONCURRENT = { concurrency: "unbounded" } as const;

/** @hime5 fu4.run.one-by-one */
const ONE_BY_ONE = { concurrency: 1 } as const;

/** @hime5 fu4.run.default-phase */
const DEFAULT_PHASE = 0;

const phaseOf = ({ rule }: ActiveRule<Rule>): number => rule.meta.phase ?? DEFAULT_PHASE;

const byPhase: Order.Order<ActiveRule<Rule>> = Order.mapInput(Order.Number, phaseOf);

const appliesTo =
  (kind: InputKind) =>
  ({ rule }: ActiveRule<Rule>): boolean =>
    pipe(
      rule.meta.kinds,
      Arr.some((each) => each === kind),
    );

const fixOf = (fix: Report["fix"]): Pick<Diagnostic, "fix"> =>
  pipe(
    Option.fromNullishOr(fix),
    Option.match({
      onNone: () => ({}),
      onSome: ({ start, end, text }) => ({ fix: { range: [start, end], text } }),
    }),
  );

const diagnosticOf =
  (input: FileInput, active: ActiveRule<Rule>) =>
  ({ fix, ...report }: Report): Diagnostic => ({
    ...report,
    ...fixOf(fix),
    path: input.path,
    rule: active.id,
  });

const projectFor = ({ project }: FileInput, { rule }: ActiveRule<Rule>): Project => {
  if (rule.meta.readsOtherFiles === true) {
    return project;
  }
  return CLOSED;
};

const checked = (active: ActiveRule<Rule>, context: RuleContext): Effect.Effect<void> =>
  Effect.suspend(() => {
    const result = active.rule.check(context);
    if (Effect.isEffect(result)) {
      return result;
    }
    return Effect.void;
  });

const runRule =
  (input: FileInput) =>
  (active: ActiveRule<Rule>): Effect.Effect<readonly Diagnostic[], Fu4Error> => {
    const reports: Report[] = [];
    const context: RuleContext = {
      filename: input.path,
      kind: input.kind,
      source: input.source,
      options: active.options,
      settings: input.settings,
      project: projectFor(input, active),
      parseScript: input.parseScript,
      parseYaml: input.parseYaml,
      report: (report) => {
        reports.push(report);
      },
    };
    return checked(active, context).pipe(
      Effect.catchCause((cause) =>
        pipe(
          Cause.squash(cause),
          failedWith(`fu4 rule ${active.id} failed on ${input.path}`),
          Effect.fail,
        ),
      ),
      Effect.map(() => pipe(reports, Arr.map(diagnosticOf(input, active)))),
      Effect.withSpan("fu4.rule", {
        captureStackTrace: false,
        attributes: { "fu4.rule.id": active.id, "code.file.path": input.path },
      }),
    );
  };

const runPhase =
  (input: FileInput, active: readonly ActiveRule<Rule>[]) =>
  (phase: number): Effect.Effect<readonly (readonly Diagnostic[])[], Fu4Error> =>
    Effect.forEach(
      pipe(
        active,
        Arr.filter((rule) => phaseOf(rule) === phase),
      ),
      runRule(input),
      CONCURRENT,
    );

/** @stability experimental */
export const runFile = Effect.fn(function* runFile(input: FileInput) {
  const active = pipe(input.rules, Arr.filter(appliesTo(input.kind)), Arr.sortBy(byPhase));
  const phases = pipe(active, Arr.map(phaseOf), Arr.dedupe);
  const results = yield* Effect.forEach(phases, runPhase(input, active), ONE_BY_ONE);
  return pipe(Arr.flatten(results), Arr.flatten);
});

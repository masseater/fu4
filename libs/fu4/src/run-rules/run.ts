import type { defineLinter } from "@r_masseater/vpa-lintframe";
import { Array as Arr, Effect, Option, Order, String as Str, pipe } from "effect";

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
}

/** @hime5 fu4.run.concurrent */
const CONCURRENT = { concurrency: "unbounded" } as const;

/** @hime5 fu4.run.default-phase */
const DEFAULT_PHASE = 0;

const byPhase: Order.Order<ActiveRule<Rule>> = Order.mapInput(
  Order.Number,
  ({ rule }: ActiveRule<Rule>) => rule.meta.phase ?? DEFAULT_PHASE,
);

const appliesTo =
  (kind: InputKind) =>
  ({ rule }: ActiveRule<Rule>): boolean =>
    pipe(
      rule.meta.kinds ?? ["workflow"],
      Arr.some((each) => each === kind),
    );

/** @hime5 fu4.run.byte-order-mark */
const BYTE_ORDER_MARK = "\uFEFF";

/** @hime5 fu4.run.text-start */
const TEXT_START = 0;

const markLengthOf = (text: string): number => {
  if (Str.startsWith(BYTE_ORDER_MARK)(text)) {
    return BYTE_ORDER_MARK.length;
  }
  return TEXT_START;
};

const fixOf = (text: string, fix: Report["fix"]): Pick<Diagnostic, "fix"> => {
  const mark = markLengthOf(text);
  return pipe(
    Option.fromNullishOr(fix),
    Option.match({
      onNone: () => ({}),
      onSome: ({ start, end, text: written }) => ({
        fix: { range: [start - mark, end - mark], text: written },
      }),
    }),
  );
};

const diagnosticOf =
  (input: FileInput, active: ActiveRule<Rule>) =>
  ({ rule, fix, ...report }: Report): Diagnostic => ({
    path: input.path,
    ...report,
    ...fixOf(input.source.text, fix),
    rule: rule ?? active.id,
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
      report: (report) => {
        reports.push(report);
      },
    };
    return checked(active, context).pipe(
      Effect.catchCause((cause) =>
        cause.pipe(failedWith(`fu4 rule ${active.id} failed on ${input.path}`), Effect.fail),
      ),
      Effect.map(() => pipe(reports, Arr.map(diagnosticOf(input, active)))),
      Effect.withSpan("fu4.rule", {
        attributes: { "fu4.rule.id": active.id, "code.file.path": input.path },
      }),
    );
  };

/** @stability experimental */
export const runFile = Effect.fn(function* runFile(input: FileInput) {
  const active = pipe(input.rules, Arr.filter(appliesTo(input.kind)), Arr.sortBy(byPhase));
  const results = yield* Effect.forEach(active, runRule(input), CONCURRENT);
  return Arr.flatten(results);
});

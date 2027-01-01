import { Array as Arr, Cause, Effect, Order, String as Str, pipe } from "effect";

import type {
  ReadFile,
  ActiveRule,
  Finding,
  InputKind,
  Project,
  Report,
  Rule,
  RuleContext,
} from "#/config/index.ts";

import { CLOSED } from "./closed-project.ts";

/**
 * @hime5 fu4.run.file-input
 * @stability experimental
 */
export interface FileInput
  extends ReadFile, Pick<RuleContext, "settings" | "project" | "parseScript" | "parseYaml"> {
  readonly rules: readonly ActiveRule<Rule>[];
}

/** @hime5 fu4.run.concurrent */
const CONCURRENT = { concurrency: "unbounded" } as const;

/** @hime5 fu4.run.one-by-one */
const ONE_BY_ONE = { concurrency: 1 } as const;

/** @hime5 fu4.run.default-phase */
const DEFAULT_PHASE = 0;

/** @hime5 fu4.run.file-start */
const FILE_START = { line: 1, column: 1 } as const;

const phaseOf = ({ rule }: ActiveRule<Rule>): number => rule.meta.phase ?? DEFAULT_PHASE;

const byPhase: Order.Order<ActiveRule<Rule>> = Order.mapInput(Order.Number, phaseOf);

const appliesTo =
  (kind: InputKind) =>
  ({ rule }: ActiveRule<Rule>): boolean =>
    pipe(
      rule.meta.kinds,
      Arr.some((each) => each === kind),
    );

const documented = ({ meta: { docs = "" } }: Rule, message: string): string => {
  if (Str.includes(docs)(message)) {
    return message;
  }
  return `${message} (${docs})`;
};

const findingOf =
  (input: FileInput, { id, rule }: ActiveRule<Rule>) =>
  ({ message, ...report }: Report): Finding => ({
    ...report,
    message: documented(rule, message),
    file: input.path,
    rule: id,
  });

const stopped =
  (input: FileInput, { id }: ActiveRule<Rule>) =>
  (cause: Cause.Cause<never>): Finding => ({
    ...FILE_START,
    message: `the rule stopped with an error and did not check the whole file: ${String(Cause.squash(cause))}`,
    file: input.path,
    rule: id,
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
  (active: ActiveRule<Rule>): Effect.Effect<readonly Finding[]> => {
    const found: Finding[] = [];
    const diagnosed = findingOf(input, active);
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
        found.push(diagnosed(report));
      },
    };
    return checked(active, context).pipe(
      Effect.matchCause({
        onFailure: (cause) => [...found, stopped(input, active)(cause)],
        onSuccess: () => found,
      }),
      Effect.withSpan("fu4.rule", {
        captureStackTrace: false,
        attributes: { "fu4.rule.id": active.id, "code.file.path": input.path },
      }),
    );
  };

const runPhase =
  (input: FileInput, active: readonly ActiveRule<Rule>[]) =>
  (phase: number): Effect.Effect<readonly (readonly Finding[])[]> =>
    Effect.forEach(
      pipe(
        active,
        Arr.filter((rule) => phaseOf(rule) === phase),
      ),
      runRule(input),
      CONCURRENT,
    );

/** @stability experimental */
export const runFile: (input: FileInput) => Effect.Effect<readonly Finding[]> = Effect.fn(
  function* runFile(input: FileInput) {
    const active = pipe(input.rules, Arr.filter(appliesTo(input.kind)), Arr.sortBy(byPhase));
    const phases = pipe(active, Arr.map(phaseOf), Arr.dedupe);
    const results = yield* Effect.forEach(phases, runPhase(input, active), ONE_BY_ONE);
    return pipe(Arr.flatten(results), Arr.flatten);
  },
);

import { Array as Arr, pipe } from "effect";

import { sortedRecord } from "#/collections.ts";
import type { ExecAction, ExecRun, Input } from "#/workflow/job-types.ts";

import { foldEntries, keep, rejecting, setters } from "./fold.ts";
import type { Handler, Handlers } from "./fold.ts";
import { caselessSection, entryText } from "./mapping.ts";
import type { Entry } from "./mapping.ts";
import type { Sink } from "./sink.ts";

/** @hime5 fu4-rules.exec.composite-step-keys */
export const COMPOSITE_STEP_KEYS: readonly string[] = [
  "id",
  "if",
  "name",
  "env",
  "continue-on-error",
];

/** @hime5 fu4-rules.exec.job-step-keys */
export const JOB_STEP_KEYS: readonly string[] = [...COMPOSITE_STEP_KEYS, "timeout-minutes"];

/** @hime5 fu4-rules.exec.step-syntax */
export interface StepSyntax {
  readonly sink: Sink;
  readonly common: readonly string[];
}

const kept = <State>(common: readonly string[]): Handlers<State> =>
  pipe(
    common,
    Arr.map((key): readonly [string, Handler<State>] => [key, keep]),
  );

/** @hime5 fu4-rules.exec.with-state */
interface WithState {
  readonly action: ExecAction;
  readonly inputs: readonly (readonly [string, Input])[];
}

const withInput =
  (sink: Sink, docker: boolean): Handler<WithState> =>
  (state, item) => {
    if (docker && item.id === "entrypoint") {
      return { ...state, action: { ...state.action, entrypoint: entryText(sink)(false)(item) } };
    }
    if (docker && item.id === "args") {
      return { ...state, action: { ...state.action, args: entryText(sink)(true)(item) } };
    }
    const input: Input = { name: item.key, value: entryText(sink)(true)(item) };
    return { ...state, inputs: [...state.inputs, [item.id, input]] };
  };

const parseWith =
  (sink: Sink, docker: boolean): Handler<ExecAction> =>
  (action, entry) => {
    const state = foldEntries<WithState>({
      entries: caselessSection(sink)("with", entry.value),
      initial: { action, inputs: [] },
      handlers: [],
      unknown: withInput(sink, docker),
    });
    return { ...state.action, inputs: sortedRecord(state.inputs) };
  };

export const execAction =
  ({ sink, common }: StepSyntax) =>
  (entries: readonly Entry[], docker: boolean): ExecAction =>
    foldEntries<ExecAction>({
      entries,
      initial: { type: "action" },
      handlers: [
        ...kept<ExecAction>(common),
        ["uses", setters<ExecAction>().set("uses", entryText(sink)(false))],
        ["with", parseWith(sink, docker)],
      ],
      unknown: rejecting({
        sink,
        section: "step to execute action",
        expected: [...common, "uses", "with"],
      }),
    });

const runHandler =
  (sink: Sink): Handler<ExecRun> =>
  (state, entry) => ({ ...state, run: entryText(sink)(false)(entry), runPosition: entry.key });

export const execRun =
  ({ sink, common }: StepSyntax) =>
  (entries: readonly Entry[]): ExecRun => {
    const { set } = setters<ExecRun>();
    return foldEntries<ExecRun>({
      entries,
      initial: { type: "run" },
      handlers: [
        ...kept<ExecRun>(common),
        ["run", runHandler(sink)],
        ["shell", set("shell", entryText(sink)(false))],
        ["working-directory", set("workingDirectory", entryText(sink)(false))],
      ],
      unknown: rejecting({
        sink,
        section: "step to run shell command",
        expected: [...common, "run", "shell", "working-directory"],
      }),
    });
  };

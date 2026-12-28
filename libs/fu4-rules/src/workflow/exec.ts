import { sortedRecord } from "#/collections.ts";
import type { ExecAction, ExecRun, Input } from "#/workflow/job-types.ts";

import { foldEntries, rejecting, setters } from "./fold.ts";
import type { Handler } from "./fold.ts";
import type { Section } from "./keys.ts";
import { caselessSection, entryText } from "./mapping.ts";
import type { Entry } from "./mapping.ts";
import type { Sink } from "./sink.ts";

/** @hime5 fu4-rules.exec.step-keys */
export interface StepKeys {
  readonly run: Section;
  readonly action: Section;
  readonly control: Readonly<Record<string, Section>>;
}

/** @hime5 fu4-rules.exec.composite-step-keys */
export const COMPOSITE_STEP_KEYS: StepKeys = {
  run: "compositeRunStep",
  action: "compositeActionStep",
  control: {},
};

/** @hime5 fu4-rules.exec.job-step-keys */
export const JOB_STEP_KEYS: StepKeys = {
  run: "runStep",
  action: "actionStep",
  control: {
    wait: "waitStep",
    "wait-all": "waitAllStep",
    cancel: "cancelStep",
    parallel: "parallelStep",
  },
};

/** @hime5 fu4-rules.exec.step-syntax */
export interface StepSyntax {
  readonly sink: Sink;
  readonly keys: StepKeys;
}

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
  ({ sink, keys }: StepSyntax) =>
  (entries: readonly Entry[], docker: boolean): ExecAction =>
    foldEntries<ExecAction>({
      entries,
      initial: { type: "action" },
      handlers: [
        ["uses", setters<ExecAction>().set("uses", entryText(sink)(false))],
        ["with", parseWith(sink, docker)],
      ],
      unknown: rejecting({
        sink,
        section: "step to execute action",
        keys: keys.action,
      }),
    });

const runHandler =
  (sink: Sink): Handler<ExecRun> =>
  (state, entry) => ({ ...state, run: entryText(sink)(false)(entry), runPosition: entry.key });

export const execRun =
  ({ sink, keys }: StepSyntax) =>
  (entries: readonly Entry[]): ExecRun => {
    const { set } = setters<ExecRun>();
    return foldEntries<ExecRun>({
      entries,
      initial: { type: "run" },
      handlers: [
        ["run", runHandler(sink)],
        ["shell", set("shell", entryText(sink)(false))],
        ["working-directory", set("workingDirectory", entryText(sink)(false))],
      ],
      unknown: rejecting({
        sink,
        section: "step to run shell command",
        keys: keys.run,
      }),
    });
  };

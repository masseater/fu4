import { String as Str } from "effect";

import {
  parseBool,
  parseEnv,
  parseString,
  parseTimeoutMinutes,
  setters,
} from "#/decoding/index.ts";
import type { Entry, Handler, Handlers, Sink } from "#/decoding/index.ts";
import type { Step } from "#/model/index.ts";

/** @hime5 fu4-workflow-model.steps.shape */
export type Shape = "unknown" | "action" | "docker" | "run";

/** @hime5 fu4-workflow-model.steps.step-state */
export interface StepState {
  readonly step: Step;
  readonly shape: Shape;
}

const lift =
  (handler: Handler<Step>): Handler<StepState> =>
  (state, entry) => ({ ...state, step: handler(state.step, entry) });

const usesShape: Handler<StepState> = (state, entry) => {
  if (Str.startsWith("docker://")(entry.value.value)) {
    return { ...state, shape: "docker" };
  }
  return { ...state, shape: "action" };
};

const runShape: Handler<StepState> = (state) => ({ ...state, shape: "run" });

export const stepHandlers = (sink: Sink): Handlers<StepState> => {
  const { set, setSome } = setters<Step>();
  const text =
    (allowEmpty: boolean) =>
    (entry: Entry): NonNullable<Step["name"]> =>
      parseString(sink)(entry.value, allowEmpty);
  return [
    ["id", lift(set("id", text(false)))],
    ["if", lift(set("condition", text(false)))],
    ["name", lift(set("name", text(true)))],
    ["env", lift(set("env", (entry) => parseEnv(sink)(entry.value)))],
    [
      "continue-on-error",
      lift(setSome("continueOnError", (entry) => parseBool(sink)(entry.value))),
    ],
    [
      "timeout-minutes",
      lift(setSome("timeoutMinutes", (entry) => parseTimeoutMinutes(sink)(entry.value))),
    ],
    ["uses", usesShape],
    ["run", runShape],
  ];
};

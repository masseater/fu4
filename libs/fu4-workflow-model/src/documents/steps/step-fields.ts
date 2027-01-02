import { DOCKER_PREFIX } from "@r_masseater/fu4-rule-kit/uses";
import { String as Str } from "effect";

import {
  emptyableEntryText,
  entryText,
  parseBool,
  parseEnv,
  parseTimeoutMinutes,
  setters,
} from "#/documents/decoding/index.ts";
import type { Handler, Handlers, Sink } from "#/documents/decoding/index.ts";
import type { Step } from "#/workflow-tree/index.ts";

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
  if (Str.startsWith(DOCKER_PREFIX)(entry.value.value)) {
    return { ...state, shape: "docker" };
  }
  return { ...state, shape: "action" };
};

const runShape: Handler<StepState> = (state) => ({ ...state, shape: "run" });

export const stepHandlers = (sink: Sink): Handlers<StepState> => {
  const { set, setSome } = setters<Step>();
  return [
    ["id", lift(set("id", entryText(sink)))],
    ["if", lift(set("condition", entryText(sink)))],
    ["name", lift(set("name", emptyableEntryText(sink)))],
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

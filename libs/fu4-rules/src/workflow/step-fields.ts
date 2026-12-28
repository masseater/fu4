import { String as Str } from "effect";

import type { Step } from "#/workflow/job-types.ts";

import { setters } from "./fold.ts";
import type { Handler, Handlers } from "./fold.ts";
import type { Entry } from "./mapping.ts";
import { parseBool, parseString, parseTimeoutMinutes } from "./scalar.ts";
import { parseEnv } from "./sections.ts";
import type { Sink } from "./sink.ts";

/** @hime5 fu4-rules.step-fields.shape */
export type Shape = "unknown" | "action" | "docker" | "run";

/** @hime5 fu4-rules.step-fields.step-state */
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

import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { YamlNode } from "#/fu4.ts";
import type { Exec, Step } from "#/workflow/job-types.ts";

import { execAction, execRun } from "./exec.ts";
import type { StepSyntax } from "./exec.ts";
import { foldEntries, keep, setters } from "./fold.ts";
import type { Handler, Handlers } from "./fold.ts";
import { parseMapping } from "./mapping.ts";
import type { Entry } from "./mapping.ts";
import { parseBool, parseString, parseTimeoutMinutes } from "./scalar.ts";
import { parseEnv } from "./sections.ts";
import { checkSequence } from "./sequence.ts";
import type { Sink } from "./sink.ts";

/** @hime5 fu4-rules.steps.shape */
type Shape = "unknown" | "action" | "docker" | "run";

/** @hime5 fu4-rules.steps.step-state */
interface StepState {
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

const stepHandlers = (sink: Sink): Handlers<StepState> => {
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

const execOf =
  (syntax: StepSyntax) =>
  (shape: Shape, entries: readonly Entry[]): Option.Option<Exec> => {
    if (shape === "run") {
      return Option.some(execRun(syntax)(entries));
    }
    if (shape === "unknown") {
      return Option.none();
    }
    return Option.some(execAction(syntax)(entries, shape === "docker"));
  };

const parseStep =
  (syntax: StepSyntax) =>
  (node: YamlNode): Step => {
    const { sink } = syntax;
    const entries = parseMapping(sink)({
      place: 'element of "steps" section',
      node,
      allowEmpty: false,
      caseSensitive: true,
    });
    const state = foldEntries<StepState>({
      entries,
      initial: { step: {}, shape: "unknown" },
      handlers: stepHandlers(sink),
      unknown: keep,
    });
    if (state.shape === "unknown") {
      sink.error(node, 'step must run script with "run" section or run action with "uses" section');
    }
    return Option.match(execOf(syntax)(state.shape, entries), {
      onNone: () => state.step,
      onSome: (exec): Step => ({ ...state.step, exec }),
    });
  };

/** @hime5 fu4-rules.steps.steps-syntax */
export interface StepsSyntax extends StepSyntax {
  readonly allowEmpty: boolean;
}

export const parseSteps =
  (syntax: StepsSyntax) =>
  (node: YamlNode): Option.Option<readonly Step[]> => {
    const { sink, allowEmpty } = syntax;
    if (!checkSequence(sink)({ section: "steps", node, allowEmpty })) {
      return Option.none();
    }
    return Option.some(
      pipe(
        node.children,
        Arr.map((child) => parseStep(syntax)(child)),
      ),
    );
  };

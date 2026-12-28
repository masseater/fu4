import { Array as Arr, Option, pipe } from "effect";

import type { YamlNode } from "#/fu4.ts";
import type { Exec, Step } from "#/workflow/job-types.ts";

import { controlOf, parseControl } from "./control-steps.ts";
import { execAction, execRun } from "./exec.ts";
import type { StepSyntax } from "./exec.ts";
import { foldEntries, keep } from "./fold.ts";
import { parseMapping } from "./mapping.ts";
import type { Entry } from "./mapping.ts";
import { checkSequence } from "./sequence.ts";
import type { SequenceInput } from "./sequence.ts";
import { stepHandlers } from "./step-fields.ts";
import type { Shape, StepState } from "./step-fields.ts";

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

const parseExec =
  (syntax: StepSyntax) =>
  (node: YamlNode, entries: readonly Entry[]): Step => {
    const { sink } = syntax;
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

/** @hime5 fu4-rules.steps.parallel */
const PARALLEL = "parallel";

const stepsIn =
  (syntax: StepSyntax) =>
  (input: SequenceInput): Option.Option<readonly Step[]> => {
    const { sink } = syntax;
    const stepsOf = (node: YamlNode): readonly Step[] => {
      const entries = parseMapping(sink)({
        place: 'element of "steps" section',
        node,
        allowEmpty: false,
        caseSensitive: true,
      });
      const control = controlOf(syntax)(entries);
      if (Option.isNone(control)) {
        return [parseExec(syntax)(node, entries)];
      }
      const step = parseControl(sink, control.value, entries);
      const { id, value } = control.value.entry;
      if (id !== PARALLEL) {
        return [step];
      }
      return Option.getOrElse(
        stepsIn(syntax)({ section: PARALLEL, node: value, allowEmpty: false }),
        Arr.empty<Step>,
      );
    };
    return pipe(
      input,
      Option.liftPredicate(checkSequence(sink)),
      Option.map(({ node }) => pipe(node.children, Arr.flatMap(stepsOf))),
    );
  };

/** @hime5 fu4-rules.steps.steps-syntax */
export interface StepsSyntax extends StepSyntax {
  readonly allowEmpty: boolean;
}

export const parseSteps =
  (syntax: StepsSyntax) =>
  (node: YamlNode): Option.Option<readonly Step[]> =>
    stepsIn(syntax)({ section: "steps", node, allowEmpty: syntax.allowEmpty });

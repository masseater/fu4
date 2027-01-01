import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-rule-kit/yaml";

import { parseString, parseStringSequence } from "#/decoding/index.ts";
import type { Entry, Handler, Sink } from "#/decoding/index.ts";
import type { Job, WorkflowCall } from "#/model/index.ts";

import { parseCallValues } from "./runner.ts";

/** @hime5 fu4-workflow-model.jobs.job-state */
export interface JobState {
  readonly job: Job;
  readonly call: WorkflowCall;
  readonly stepsOnly?: Text;
  readonly callOnly?: Text;
}

export const forJob =
  (handler: Handler<Job>): Handler<JobState> =>
  (state, entry) => ({ ...state, job: handler(state.job, entry) });

export const stepsOnly =
  (handler: Handler<Job>): Handler<JobState> =>
  (state, entry) => ({ ...forJob(handler)(state, entry), stepsOnly: entry.key });

export const callOnly =
  (handler: Handler<WorkflowCall>): Handler<JobState> =>
  (state, entry) => ({ ...state, call: handler(state.call, entry), callOnly: entry.key });

export const needs =
  (sink: Sink) =>
  (entry: Entry): readonly Text[] => {
    if (entry.value.kind === YAML_KIND.scalar) {
      return [parseString(sink)(entry.value, false)];
    }
    return parseStringSequence(sink)({
      section: "needs",
      node: entry.value,
      allowEmpty: false,
      allowElementEmpty: false,
    });
  };

export const callSecrets =
  (sink: Sink): Handler<WorkflowCall> =>
  (call, entry) => {
    const node = entry.value;
    if (node.kind !== YAML_KIND.scalar) {
      return { ...call, secrets: parseCallValues(sink)("secrets", node) };
    }
    if (node.value === "inherit") {
      return { ...call, inheritSecrets: true };
    }
    sink.error(
      node,
      `expected mapping node for secrets or "inherit" string node but found ${quote(node.value)} node`,
    );
    return call;
  };

export const emptyJob = (id: Text): Job => ({
  id,
  needs: [],
  outputs: {},
  line: id.line,
  column: id.column,
});

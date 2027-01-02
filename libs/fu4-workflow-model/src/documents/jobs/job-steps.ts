import { ENVIRONMENT_KEY } from "@r_masseater/fu4-rule-kit/keys";

import {
  checking,
  parseBool,
  parseDefaults,
  parseEnv,
  parseEnvironment,
  parseOutputs,
  parseTimeoutMinutes,
  setters,
} from "#/documents/decoding/index.ts";
import type { Handlers, Sink } from "#/documents/decoding/index.ts";
import { JOB_STEP_KEYS, parseSteps } from "#/documents/steps/index.ts";
import type { Job } from "#/workflow-tree/index.ts";

import { parseContainer } from "./container.ts";
import { stepsOnly } from "./job-fields.ts";
import type { JobState } from "./job-fields.ts";
import { parseRunsOn } from "./runner.ts";

export const stepHandlers = (sink: Sink): Handlers<JobState> => {
  const { set, setSome } = setters<Job>();
  const steps = parseSteps({ sink, keys: JOB_STEP_KEYS, allowEmpty: false });
  return [
    ["runs-on", stepsOnly(set("runsOn", (entry) => parseRunsOn(sink)(entry.value)))],
    [
      ENVIRONMENT_KEY.section,
      stepsOnly(set("environment", (entry) => parseEnvironment(sink)(entry.key, entry.value))),
    ],
    ["outputs", stepsOnly(set("outputs", (entry) => parseOutputs(sink)(entry.value)))],
    ["env", stepsOnly(set("env", (entry) => parseEnv(sink)(entry.value)))],
    ["defaults", stepsOnly(set("defaults", (entry) => parseDefaults(sink)(entry.value)))],
    ["steps", stepsOnly(setSome("steps", (entry) => steps(entry.value)))],
    [
      "timeout-minutes",
      stepsOnly(setSome("timeoutMinutes", (entry) => parseTimeoutMinutes(sink)(entry.value))),
    ],
    [
      "cancel-timeout-minutes",
      stepsOnly(
        checking((node) => {
          parseTimeoutMinutes(sink)(node);
        }),
      ),
    ],
    [
      "continue-on-error",
      stepsOnly(setSome("continueOnError", (entry) => parseBool(sink)(entry.value))),
    ],
    [
      "container",
      stepsOnly(
        set("container", (entry) => parseContainer(sink)("container", entry.key, entry.value)),
      ),
    ],
  ];
};

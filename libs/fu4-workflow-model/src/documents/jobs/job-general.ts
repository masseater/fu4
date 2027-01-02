import {
  checkCacheMode,
  checking,
  emptyableEntryText,
  entryText,
  parseConcurrency,
  parsePermissions,
  setters,
  parseNamedTexts,
} from "#/documents/decoding/index.ts";
import type { Handlers, Sink } from "#/documents/decoding/index.ts";
import type { Job, WorkflowCall } from "#/workflow-tree/index.ts";

import { parseServices } from "./container.ts";
import { callOnly, callSecrets, forJob, needs } from "./job-fields.ts";
import type { JobState } from "./job-fields.ts";
import { parseSnapshot } from "./snapshot.ts";
import { parseStrategy } from "./strategy.ts";

export const generalHandlers = (sink: Sink): Handlers<JobState> => {
  const { set, setSome } = setters<Job>();
  const call = setters<WorkflowCall>();
  return [
    ["name", forJob(set("name", emptyableEntryText(sink)))],
    ["needs", forJob(set("needs", needs(sink)))],
    ["permissions", forJob(set("permissions", (entry) => parsePermissions(sink)(entry.value)))],
    [
      "concurrency",
      forJob(set("concurrency", (entry) => parseConcurrency(sink)(entry.key, entry.value))),
    ],
    ["cache-mode", checking(checkCacheMode(sink))],
    ["if", forJob(set("condition", entryText(sink)))],
    ["strategy", forJob(set("strategy", (entry) => parseStrategy(sink)(entry.value)))],
    ["services", forJob(set("services", (entry) => parseServices(sink)(entry.value)))],
    [
      "snapshot",
      forJob(setSome("snapshot", (entry) => parseSnapshot(sink)(entry.key, entry.value))),
    ],
    ["uses", callOnly(call.set("uses", entryText(sink)))],
    ["with", callOnly(call.set("inputs", (entry) => parseNamedTexts(sink)("with", entry.value)))],
    ["secrets", callOnly(callSecrets(sink))],
  ];
};

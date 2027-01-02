import type { Source, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { Array as Arr, Option } from "effect";

import type { Workflow } from "#/workflow-tree/index.ts";

import {
  caselessSection,
  checkCacheMode,
  checking,
  emptyableEntryText,
  entryRecord,
  entryText,
  foldEntries,
  parseConcurrency,
  parseDefaults,
  parseEnv,
  parsePermissions,
  rejecting,
  reportMissing,
  parseMapping,
  setters,
} from "./decoding/index.ts";
import type { Sink } from "./decoding/index.ts";
import { parseJob } from "./jobs/index.ts";
import { parseEvents } from "./triggers/index.ts";

/** @hime5 fu4-workflow-model.documents.file-start */
const FILE_START = 1;

/** @hime5 fu4-workflow-model.documents.root-place */
const ROOT_PLACE = '"workflow" section';

/** @hime5 fu4-workflow-model.documents.empty-workflow */
export const EMPTY_WORKFLOW: Workflow = {};

const parseRoot =
  (sink: Sink) =>
  (root: YamlNode): Workflow => {
    const { set, setSome } = setters<Workflow>();
    const workflow = foldEntries<Workflow>({
      entries: parseMapping(sink)({
        place: ROOT_PLACE,
        node: root,
        allowEmpty: false,
        caseSensitive: true,
      }),
      initial: EMPTY_WORKFLOW,
      handlers: [
        ["name", set("name", emptyableEntryText(sink))],
        ["on", setSome("on", (entry) => parseEvents(sink)(entry.value))],
        ["permissions", set("permissions", (entry) => parsePermissions(sink)(entry.value))],
        ["env", set("env", (entry) => parseEnv(sink)(entry.value))],
        ["defaults", set("defaults", (entry) => parseDefaults(sink)(entry.value))],
        [
          "concurrency",
          set("concurrency", (entry) => parseConcurrency(sink)(entry.key, entry.value)),
        ],
        ["cache-mode", checking(checkCacheMode(sink))],
        [
          "jobs",
          set("jobs", (entry) =>
            entryRecord((job) => parseJob(sink)(job.key, job.value))(
              caselessSection(sink)("jobs", entry.value),
            ),
          ),
        ],
        ["run-name", set("runName", entryText(sink))],
      ],
      unknown: rejecting({ sink, section: ROOT_PLACE, keys: "workflow" }),
    });
    reportMissing(sink)(workflow.on, root, '"on" section is missing in workflow');
    reportMissing(sink)(workflow.jobs, root, '"jobs" section is missing in workflow');
    return workflow;
  };

export const parseWorkflow =
  (sink: Sink) =>
  (source: Source): Option.Option<Workflow> => {
    for (const problem of source.errors) {
      sink.error(problem, problem.message);
    }
    const root = Option.fromNullishOr(source.yaml);
    if (Option.isSome(root)) {
      return Option.some(parseRoot(sink)(root.value));
    }
    if (Arr.isReadonlyArrayNonEmpty(source.errors)) {
      return Option.none();
    }
    sink.error({ line: FILE_START, column: FILE_START }, "workflow is empty");
    return Option.some(EMPTY_WORKFLOW);
  };

import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { Option, Predicate } from "effect";

import {
  foldEntries,
  parseBool,
  parseInteger,
  rejecting,
  section,
  setters,
} from "#/documents/decoding/index.ts";
import type { Entry, Sink } from "#/documents/decoding/index.ts";
import type { Strategy } from "#/workflow-tree/index.ts";

import { parseMatrix } from "./matrix.ts";

/** @hime5 fu4-workflow-model.jobs.positive-above */
const POSITIVE_ABOVE = 0;

const maxParallel =
  (sink: Sink) =>
  (entry: Entry): ReturnType<ReturnType<typeof parseInteger>> => {
    const parsed = parseInteger(sink)(entry.value);
    if (
      Option.isSome(parsed) &&
      Predicate.isUndefined(parsed.value.expression) &&
      parsed.value.value <= POSITIVE_ABOVE
    ) {
      sink.error(
        entry.value,
        `value at "max-parallel" must be greater than zero: ${String(parsed.value.value)}`,
      );
    }
    return parsed;
  };

export const parseStrategy =
  (sink: Sink) =>
  (node: YamlNode): Strategy => {
    const { setSome } = setters<Strategy>();
    return foldEntries<Strategy>({
      entries: section(sink)("strategy", node),
      initial: {},
      handlers: [
        [
          "matrix",
          setSome("matrix", (entry) => Option.some(parseMatrix(sink)(entry.key, entry.value))),
        ],
        ["fail-fast", setSome("failFast", (entry) => parseBool(sink)(entry.value))],
        ["max-parallel", setSome("maxParallel", maxParallel(sink))],
      ],
      unknown: rejecting({
        sink,
        section: "strategy",
        keys: "strategy",
      }),
    });
  };

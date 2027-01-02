import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import { Option, Record as Rec } from "effect";

import {
  caselessSection,
  foldEntries,
  parseExpression,
  setters,
  sortedRecord,
} from "#/documents/decoding/index.ts";
import type { Handler, Sink } from "#/documents/decoding/index.ts";
import type { Matrix } from "#/workflow-tree/index.ts";

import { combinations, row } from "./matrix-values.ts";

const addRow =
  (sink: Sink): Handler<Matrix> =>
  (state, entry) =>
    Option.match(row(sink)(entry), {
      onNone: () => state,
      onSome: (value): Matrix => ({ ...state, rows: { ...state.rows, [entry.id]: value } }),
    });

const emptyMatrix = (at: Position): Matrix => ({ rows: {}, line: at.line, column: at.column });

export const parseMatrix =
  (sink: Sink) =>
  (at: Position, node: YamlNode): Matrix => {
    if (node.kind === YAML_KIND.scalar) {
      return {
        ...emptyMatrix(node),
        ...optional("expression")(parseExpression(sink)(node, "matrix")),
      };
    }
    const { setSome } = setters<Matrix>();
    const matrix = foldEntries<Matrix>({
      entries: caselessSection(sink)("matrix", node),
      initial: emptyMatrix(at),
      handlers: [
        ["include", setSome("include", (entry) => combinations(sink)("include", entry))],
        ["exclude", setSome("exclude", (entry) => combinations(sink)("exclude", entry))],
      ],
      unknown: addRow(sink),
    });
    return { ...matrix, rows: sortedRecord(Rec.toEntries(matrix.rows)) };
  };

import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { Option } from "effect";

import {
  entryText,
  foldEntries,
  mayParseExpression,
  parseStringOrSequence,
  rejecting,
  section,
  setters,
} from "#/documents/decoding/index.ts";
import type { Handler, Sink } from "#/documents/decoding/index.ts";
import type { Text } from "#/places/index.ts";
import type { Runner } from "#/workflow-tree/index.ts";

const labels =
  (sink: Sink) =>
  (name: string, node: YamlNode): readonly Text[] =>
    parseStringOrSequence(sink)({
      section: name,
      node,
      allowEmpty: false,
    });

const labelsHandler =
  (sink: Sink): Handler<Runner> =>
  (state, entry) =>
    Option.match(mayParseExpression(entry.value), {
      onSome: (expression): Runner => ({ ...state, labelsExpression: expression }),
      onNone: (): Runner => ({ ...state, labels: labels(sink)("labels", entry.value) }),
    });

export const parseRunsOn =
  (sink: Sink) =>
  (node: YamlNode): Runner => {
    const expression = mayParseExpression(node);
    if (Option.isSome(expression)) {
      return { labels: [], labelsExpression: expression.value };
    }
    if (node.kind === YAML_KIND.scalar || node.kind === YAML_KIND.sequence) {
      return { labels: labels(sink)("runs-on", node) };
    }
    return foldEntries<Runner>({
      entries: section(sink)("runs-on", node),
      initial: { labels: [] },
      handlers: [
        ["labels", labelsHandler(sink)],
        ["group", setters<Runner>().set("group", entryText(sink))],
      ],
      unknown: rejecting({ sink, section: "runs-on", keys: "runsOn" }),
    });
  };

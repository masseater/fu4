import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import type { Text } from "@r_masseater/fu4-rule-kit/yaml";
import { Option } from "effect";

import {
  caselessSection,
  entryRecord,
  entryText,
  foldEntries,
  mayParseExpression,
  parseString,
  parseStringOrSequence,
  rejecting,
  reportMissing,
  section,
  setters,
} from "#/decoding/index.ts";
import type { Handler, Sink } from "#/decoding/index.ts";
import type { CallValue, Runner, Snapshot } from "#/model/index.ts";

const labels =
  (sink: Sink) =>
  (name: string, node: YamlNode): readonly Text[] =>
    parseStringOrSequence(sink)({
      section: name,
      node,
      allowEmpty: false,
      allowElementEmpty: false,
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
        ["group", setters<Runner>().set("group", entryText(sink)(false))],
      ],
      unknown: rejecting({ sink, section: "runs-on", keys: "runsOn" }),
    });
  };

const snapshotMapping =
  (sink: Sink) =>
  (at: Position, node: YamlNode): Snapshot => {
    const { set } = setters<Snapshot>();
    const snapshot = foldEntries<Snapshot>({
      entries: section(sink)("on", node),
      initial: {},
      handlers: [
        ["image-name", set("imageName", entryText(sink)(false))],
        ["version", set("version", entryText(sink)(false))],
        ["if", set("condition", entryText(sink)(false))],
      ],
      unknown: rejecting({ sink, section: "snapshot", keys: "snapshot" }),
    });
    reportMissing(sink)(
      snapshot.imageName,
      at,
      '"snapshot" section must have "image-name" configuration',
    );
    return snapshot;
  };

export const parseSnapshot =
  (sink: Sink) =>
  (at: Position, node: YamlNode): Option.Option<Snapshot> => {
    if (node.kind === YAML_KIND.scalar) {
      return Option.some({ imageName: parseString(sink)(node, false) });
    }
    if (node.kind === YAML_KIND.mapping) {
      return Option.some(snapshotMapping(sink)(at, node));
    }
    sink.error(
      node,
      `"snapshot" section value must be string or mapping but found ${node.kind} node`,
    );
    return Option.none();
  };

export const parseCallValues =
  (sink: Sink) =>
  (name: string, node: YamlNode): Readonly<Record<string, CallValue>> =>
    entryRecord((entry): CallValue => ({
      name: entry.key,
      value: parseString(sink)(entry.value, true),
    }))(caselessSection(sink)(name, node));

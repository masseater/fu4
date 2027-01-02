import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { Option } from "effect";

import {
  entryText,
  foldEntries,
  parseString,
  rejecting,
  reportMissing,
  section,
  setters,
} from "#/documents/decoding/index.ts";
import type { Sink } from "#/documents/decoding/index.ts";
import type { Snapshot } from "#/workflow-tree/index.ts";

const snapshotMapping =
  (sink: Sink) =>
  (at: Position, node: YamlNode): Snapshot => {
    const { set } = setters<Snapshot>();
    const snapshot = foldEntries<Snapshot>({
      entries: section(sink)("on", node),
      initial: {},
      handlers: [
        ["image-name", set("imageName", entryText(sink))],
        ["version", set("version", entryText(sink))],
        ["if", set("condition", entryText(sink))],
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
      return Option.some({ imageName: parseString(sink)(node) });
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

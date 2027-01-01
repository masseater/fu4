import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { Option, Predicate } from "effect";

import {
  caselessSection,
  entryRecord,
  entryText,
  foldEntries,
  mayParseExpression,
  parseEnv,
  parseString,
  parseStringSequence,
  rejecting,
  reportMissing,
  section,
  setters,
} from "#/decoding/index.ts";
import type { Entry, Sink } from "#/decoding/index.ts";
import type { Container, Credentials, Services } from "#/model/index.ts";

const parseCredentials =
  (sink: Sink) =>
  (entry: Entry): Option.Option<Credentials> => {
    const expression = mayParseExpression(entry.value);
    if (Option.isSome(expression)) {
      return Option.some({ expression: expression.value });
    }
    const { set } = setters<Credentials>();
    const credentials = foldEntries<Credentials>({
      entries: section(sink)("credentials", entry.value),
      initial: {},
      handlers: [
        ["username", set("username", entryText(sink)(false))],
        ["password", set("password", entryText(sink)(false))],
      ],
      unknown: rejecting({ sink, section: "credentials", keys: "credentials" }),
    });
    if (
      Predicate.isUndefined(credentials.username) ||
      Predicate.isUndefined(credentials.password)
    ) {
      sink.error(
        entry.key,
        'both "username" and "password" must be specified in "credentials" section',
      );
      return Option.none();
    }
    return Option.some(credentials);
  };

const strings =
  (sink: Sink, name: string) =>
  (entry: Entry): Container["ports"] =>
    parseStringSequence(sink)({
      section: name,
      node: entry.value,
      allowEmpty: true,
      allowElementEmpty: false,
    });

export const parseContainer =
  (sink: Sink) =>
  (name: "container" | "services", at: Position, node: YamlNode): Container => {
    if (node.kind === YAML_KIND.scalar) {
      return { ports: [], volumes: [], image: parseString(sink)(node, false) };
    }
    const { set, setSome } = setters<Container>();
    const container = foldEntries<Container>({
      entries: section(sink)(name, node),
      initial: { ports: [], volumes: [] },
      handlers: [
        ["image", set("image", entryText(sink)(false))],
        ["credentials", setSome("credentials", parseCredentials(sink))],
        ["env", set("env", (entry) => parseEnv(sink)(entry.value))],
        ["ports", set("ports", strings(sink, "ports"))],
        ["volumes", set("volumes", strings(sink, "volumes"))],
        ["options", set("options", entryText(sink)(true))],
      ],
      unknown: rejecting({ sink, section: name, keys: name }),
    });
    reportMissing(sink)(container.image, at, `"image" is missing in ${quote(name)} section`);
    return container;
  };

export const parseServices =
  (sink: Sink) =>
  (node: YamlNode): Services => {
    const expression = mayParseExpression(node);
    if (Option.isSome(expression)) {
      return { value: {}, expression: expression.value };
    }
    const entries = caselessSection(sink)("services", node);
    return {
      value: entryRecord((entry) => ({
        name: entry.key,
        container: parseContainer(sink)("services", entry.key, entry.value),
      }))(entries),
    };
  };

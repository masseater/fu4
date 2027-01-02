import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Position, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { ENVIRONMENT_KEY } from "@r_masseater/fu4-rule-kit/keys";
import { optional } from "@r_masseater/fu4-rule-kit/record";
import { Record as Rec } from "effect";

import type {
  Concurrency,
  Defaults,
  DefaultsRun,
  Env,
  Environment,
  Job,
  NamedText,
  Permissions,
} from "#/workflow-tree/index.ts";

import { foldEntries, rejecting, setters } from "./fold.ts";
import {
  caselessSection,
  emptyableCaselessSection,
  emptyableEntryText,
  entryRecord,
  entryText,
  section,
} from "./mapping.ts";
import { parseBool, parseExpression, parseString } from "./scalar.ts";
import { reportEmpty } from "./sequence.ts";
import { reportMissing } from "./sink.ts";
import type { Sink } from "./sink.ts";

export const parsePermissions =
  (sink: Sink) =>
  (node: YamlNode): Permissions => {
    if (node.kind === YAML_KIND.scalar) {
      return { all: parseString(sink)(node), scopes: {} };
    }
    const entries = emptyableCaselessSection(sink)("permissions", node);
    return {
      scopes: entryRecord((entry) => ({ name: entry.key, value: entryText(sink)(entry) }))(entries),
    };
  };

export const parseNamedTexts =
  (sink: Sink) =>
  (name: string, node: YamlNode): Readonly<Record<string, NamedText>> =>
    entryRecord((entry): NamedText => ({
      name: entry.key,
      value: emptyableEntryText(sink)(entry),
    }))(caselessSection(sink)(name, node));

export const parseEnv =
  (sink: Sink) =>
  (node: YamlNode): Env => {
    if (node.kind === YAML_KIND.scalar) {
      return {
        vars: {},
        ...optional("expression")(parseExpression(sink)(node, 'mapping value for "env" section')),
      };
    }
    return { vars: parseNamedTexts(sink)("env", node) };
  };

const defaultsRun =
  (sink: Sink) =>
  (node: YamlNode): DefaultsRun => {
    const { set } = setters<DefaultsRun>();
    return foldEntries<DefaultsRun>({
      entries: section(sink)("run", node),
      initial: {},
      handlers: [
        ["shell", set("shell", entryText(sink))],
        ["working-directory", set("workingDirectory", entryText(sink))],
      ],
      unknown: rejecting({ sink, section: "run", keys: "defaultsRun" }),
    });
  };

export const parseDefaults =
  (sink: Sink) =>
  (node: YamlNode): Defaults => {
    const defaults = foldEntries<Defaults>({
      entries: section(sink)("defaults", node),
      initial: {},
      handlers: [
        ["run", setters<Defaults>().set("run", (entry) => defaultsRun(sink)(entry.value))],
      ],
      unknown: rejecting({ sink, section: "defaults", keys: "defaults" }),
    });
    reportMissing(sink)(defaults.run, node, '"defaults" section should have "run" section');
    return defaults;
  };

export const parseConcurrency =
  (sink: Sink) =>
  (at: Position, node: YamlNode): Concurrency => {
    if (node.kind === YAML_KIND.scalar) {
      return { group: parseString(sink)(node) };
    }
    const { set, setSome } = setters<Concurrency>();
    const concurrency = foldEntries<Concurrency>({
      entries: section(sink)("concurrency", node),
      initial: {},
      handlers: [
        ["group", set("group", entryText(sink))],
        [
          "cancel-in-progress",
          setSome("cancelInProgress", (entry) => parseBool(sink)(entry.value)),
        ],
      ],
      unknown: rejecting({
        sink,
        section: "concurrency",
        keys: "concurrency",
      }),
    });
    reportMissing(sink)(concurrency.group, at, 'group name is missing in "concurrency" section');
    return concurrency;
  };

export const parseEnvironment =
  (sink: Sink) =>
  (at: Position, node: YamlNode): Environment => {
    if (node.kind === YAML_KIND.scalar) {
      return { name: parseString(sink)(node) };
    }
    const { set, setSome } = setters<Environment>();
    const environment = foldEntries<Environment>({
      entries: section(sink)(ENVIRONMENT_KEY.section, node),
      initial: {},
      handlers: [
        ["name", set("name", entryText(sink))],
        ["url", set("url", entryText(sink))],
        [
          ENVIRONMENT_KEY.deployment,
          setSome("deployment", (entry) => parseBool(sink)(entry.value)),
        ],
      ],
      unknown: rejecting({ sink, section: ENVIRONMENT_KEY.section, keys: "environment" }),
    });
    reportMissing(sink)(environment.name, at, 'name is missing in "environment" section');
    return environment;
  };

export const parseOutputs =
  (sink: Sink) =>
  (node: YamlNode): Job["outputs"] => {
    const outputs = entryRecord(emptyableEntryText(sink))(caselessSection(sink)("outputs", node));
    if (Rec.isEmptyRecord(outputs)) {
      reportEmpty(sink)("outputs", node);
    }
    return outputs;
  };

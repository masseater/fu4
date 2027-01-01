import type { installAll } from "@r_masseater/vpa";
import { Effect, Option } from "effect";

import type { Project, RuleContext, Source } from "#/config/index.ts";
import { native, sourceView } from "#/native/index.ts";
import type { Native } from "#/native/index.ts";
import { sourceOf } from "#/source/index.ts";

type ToolError = Effect.Error<typeof installAll>;

/** @hime5 fu4.parsers.parsers */
type Parsers = () => Pick<RuleContext, "project" | "parseScript" | "parseYaml">;

const yamlOf =
  (addon: Native) =>
  (text: string): Source =>
    sourceOf(sourceView(addon.parseText(text)));

const projectsOf = (root: string, addon: Native): (() => Project) => {
  const parsed = new Map<string, Option.Option<Source>>();
  const read = (file: string): Option.Option<string> =>
    Option.fromNullishOr(addon.readText(root, file));
  const parse = (file: string): Option.Option<Source> => Option.map(read(file), yamlOf(addon));
  return () => ({
    root,
    exists: (file) => addon.pathExists(root, file),
    read,
    parse: (file) => parsed.getOrInsertComputed(file, parse),
  });
};

const yamlParser = (addon: Native): RuleContext["parseYaml"] => {
  const parsed = new Map<string, Source>();
  const parse = yamlOf(addon);
  return (text) => parsed.getOrInsertComputed(text, parse);
};

const scriptParser = (addon: Native): RuleContext["parseScript"] => {
  const parsed = new Map<string, Source>();
  return (language, text) =>
    parsed.getOrInsertComputed(`${language}\n${text}`, () =>
      sourceOf(sourceView(addon.parseScript(language, text))),
    );
};

/** @stability experimental */
export const parsersFor = (root: string): Effect.Effect<Parsers, ToolError> =>
  Effect.gen(function* openParsers() {
    const addon = yield* native;
    const projectForFile = projectsOf(root, addon);
    const parseYaml = yamlParser(addon);
    return () => ({ project: projectForFile(), parseScript: scriptParser(addon), parseYaml });
  });

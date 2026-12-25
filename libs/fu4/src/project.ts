import { Option } from "effect";

import type { Project, ScriptLanguage, Source } from "#/config/index.ts";
import { sourceView } from "#/native/index.ts";
import type { Native } from "#/native/index.ts";
import { sourceOf } from "#/source/index.ts";

/** @hime5 fu4.project.projects */
export type Projects = () => Project;

const yamlOf =
  (addon: Native) =>
  (text: string): Source =>
    sourceOf(sourceView(addon.parseText(text)));

export const projectsOf = (root: string, addon: Native): Projects => {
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

const refuse = (): never => {
  throw new Error(
    "the rule reads context.project, so it must set meta.readsOtherFiles: true; fu4 remembers what other rules find until the file itself changes",
  );
};

/** @hime5 fu4.project.closed */
export const CLOSED: Project = {
  get root(): string {
    return refuse();
  },
  exists: refuse,
  read: refuse,
  parse: refuse,
};

export const yamlParser = (addon: Native): ((text: string) => Source) => {
  const parsed = new Map<string, Source>();
  const parse = yamlOf(addon);
  return (text) => parsed.getOrInsertComputed(text, parse);
};

export const scriptParser = (
  addon: Native,
): ((language: ScriptLanguage, text: string) => Source) => {
  const parsed = new Map<string, Source>();
  return (language, text) =>
    parsed.getOrInsertComputed(`${language}\n${text}`, () =>
      sourceOf(sourceView(addon.parseScript(language, text))),
    );
};
